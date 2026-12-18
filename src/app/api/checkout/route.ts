import { NextResponse } from "next/server";
import type Stripe from "stripe";
import type { Artwork, MerchProduct, MerchVariant } from "@prisma/client";
import { prisma } from "@/lib/db";
import { canBuy } from "@/lib/availability";
import { getSettings } from "@/lib/settings";
import { releaseOrder } from "@/lib/orders";
import { printfulConfigured } from "@/lib/printful";
import { printifyConfigured } from "@/lib/printify";
import { siteUrl, stripe } from "@/lib/stripe";

const HOLD_MINUTES = 32; // a little longer than the Stripe session (31 min)
const MAX_QTY = 10;

type MerchLine = { v: MerchVariant & { product: MerchProduct }; qty: number };

function readMerch(raw: unknown): { id: string; qty: number }[] {
  if (!Array.isArray(raw)) return [];
  const byId = new Map<string, number>();
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const { id, qty } = r as { id?: unknown; qty?: unknown };
    if (typeof id !== "string") continue;
    const n = Math.floor(Number(qty));
    if (!Number.isFinite(n) || n < 1) continue;
    byId.set(id, Math.min(MAX_QTY, (byId.get(id) ?? 0) + n));
  }
  return Array.from(byId, ([id, qty]) => ({ id, qty }));
}

export async function POST(req: Request) {
  let ids: string[];
  let merchReq: { id: string; qty: number }[];
  try {
    const body = await req.json();
    ids = Array.from(new Set(((body.ids ?? []) as unknown[]).filter((x): x is string => typeof x === "string")));
    merchReq = readMerch(body.merch);
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  if (ids.length + merchReq.length === 0) return NextResponse.json({ error: "Your cart is empty." }, { status: 400 });
  if (ids.length > 20 || merchReq.length > 20) return NextResponse.json({ error: "That's a lot of items. Split it into two orders." }, { status: 400 });

  // Merch is printed to order, so there's nothing to hold. Just check it's still offered.
  let merch: MerchLine[] = [];
  if (merchReq.length) {
    const variants = await prisma.merchVariant.findMany({ where: { id: { in: merchReq.map((m) => m.id) } }, include: { product: true } });
    const connected = (v: MerchLine["v"]) =>
      v.product.provider === "printify"
        ? printifyConfigured() && v.printifyVariantId != null && Boolean(v.product.printifyId)
        : printfulConfigured() && v.printfulVariantId != null;
    const ok = (v?: MerchLine["v"]) => v && v.available && v.priceCents > 0 && v.product.published && v.product.active && connected(v);
    const gone = merchReq.filter((m) => !ok(variants.find((v) => v.id === m.id))).map((m) => m.id);
    if (gone.length) {
      return NextResponse.json(
        { error: "An item in your cart is no longer available, so it was removed.", unavailableMerch: gone },
        { status: 409 },
      );
    }
    merch = merchReq.map((m) => ({ v: variants.find((v) => v.id === m.id)!, qty: m.qty }));
  }

  const now = new Date();
  const holdUntil = new Date(now.getTime() + HOLD_MINUTES * 60_000);

  // Put the originals on hold so two people can't buy the same piece.
  const held = await prisma
    .$transaction(async (tx) => {
      let arts: Artwork[] = [];
      if (ids.length) {
        arts = await tx.artwork.findMany({ where: { id: { in: ids } } });
        const unavailable = ids.filter((id) => {
          const a = arts.find((x) => x.id === id);
          return !a || !canBuy(a);
        });
        if (unavailable.length) return { ok: false as const, unavailable };
        const res = await tx.artwork.updateMany({
          where: { id: { in: ids }, status: "AVAILABLE", OR: [{ reservedUntil: null }, { reservedUntil: { lt: now } }] },
          data: { reservedUntil: holdUntil },
        });
        if (res.count !== ids.length) throw new Error("race");
      }
      const order = await tx.order.create({
        data: {
          stripeSessionId: `pending_${crypto.randomUUID()}`,
          items: {
            create: [
              ...arts.map((a) => ({ artworkId: a.id, title: a.title, priceCents: a.priceCents! })),
              ...merch.map(({ v, qty }) => ({
                ...(v.product.provider === "printify"
                  ? { printifyProductId: v.product.printifyId, printifyVariantId: v.printifyVariantId }
                  : { printfulVariantId: v.printfulVariantId }),
                title: `${v.product.name} (${v.label})`,
                priceCents: v.priceCents,
                quantity: qty,
              })),
            ],
          },
        },
      });
      return { ok: true as const, arts, order };
    })
    .catch(() => ({ ok: false as const, unavailable: ids }));

  if (!held.ok) {
    if (held.unavailable.length === 0) return NextResponse.json({ error: "Checkout didn't start. Try again." }, { status: 500 });
    return NextResponse.json(
      { error: "A piece in your cart just sold or is on hold, so it was removed.", unavailable: held.unavailable },
      { status: 409 },
    );
  }

  const { arts, order } = held;
  const settings = await getSettings();
  const base = siteUrl();
  const abs = (url: string) => (url.startsWith("http") ? url : base + url);

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
    ...arts.map((a) => ({
      quantity: 1,
      price_data: {
        currency: "usd",
        unit_amount: a.priceCents!,
        product_data: {
          name: a.title,
          description: `${a.medium}${a.size ? `, ${a.size}` : ""}. Original artwork.`,
          images: [abs(a.imageUrl)],
        },
      },
    })),
    ...merch.map(({ v, qty }) => {
      const img = v.imageUrl || v.product.imageUrl;
      return {
        quantity: qty,
        price_data: {
          currency: "usd",
          unit_amount: v.priceCents,
          product_data: {
            name: v.product.name,
            description: `${v.label}. Printed to order.`,
            ...(img ? { images: [abs(img)] } : {}),
          },
        },
      };
    }),
  ];

  try {
    const session = await stripe().checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: lineItems,
      shipping_address_collection: { allowed_countries: ["US"] },
      // The flat rate is for originals. Merch shipping is built into its price.
      shipping_options:
        settings.shippingCents > 0 && arts.length > 0
          ? [{ shipping_rate_data: { type: "fixed_amount", display_name: "Insured shipping", fixed_amount: { amount: settings.shippingCents, currency: "usd" } } }]
          : undefined,
      phone_number_collection: { enabled: true },
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      metadata: { orderId: order.id },
      success_url: `${base}/order/success`,
      cancel_url: `${base}/api/checkout/cancel?order=${order.id}`,
    });
    await prisma.order.update({ where: { id: order.id }, data: { stripeSessionId: session.id } });
    return NextResponse.json({ url: session.url });
  } catch (e) {
    console.error("Stripe checkout failed", e);
    await releaseOrder(order.id);
    return NextResponse.json({ error: "Checkout is unavailable right now. Try again in a minute." }, { status: 502 });
  }
}
