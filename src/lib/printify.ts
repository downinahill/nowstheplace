import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { slugify } from "./format";
import { getSettings } from "./settings";
import type { ShippingDetails, Tracking } from "./printful";

/*
 * Printify connection. Works alongside Printful: each merch product comes from one or the other,
 * and a paid order sends each item to whichever service makes it.
 *
 * Env vars (Vercel → Settings → Environment Variables):
 *   PRINTIFY_API_TOKEN      personal access token from Printify → My account → Connections (required)
 *   PRINTIFY_SHOP_ID        only needed if your Printify account has more than one store
 *   PRINTIFY_WEBHOOK_SECRET any long random string; makes the shipping-update address private
 */

const API = "https://api.printify.com/v1";

export function printifyConfigured() {
  return Boolean(process.env.PRINTIFY_API_TOKEN);
}

async function pfy<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = process.env.PRINTIFY_API_TOKEN;
  if (!token) throw new Error("PRINTIFY_API_TOKEN is not set in Vercel.");
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "User-Agent": "Nowstheplace",
  };

  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(API + path, {
      method: init.method ?? "GET",
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
    });
    if (res.status === 429 && attempt < 2) {
      const wait = Math.min(Number(res.headers.get("retry-after")) || 5, 15);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    const text = await res.text();
    const json = text ? (JSON.parse(text) as unknown) : null;
    if (!res.ok) {
      const j = json as { message?: string; error?: string; errors?: unknown } | null;
      const detail = j?.errors ? ` ${JSON.stringify(j.errors)}` : "";
      throw new Error(`Printify: ${j?.message || j?.error || res.statusText}${detail}`.slice(0, 500));
    }
    return json as T;
  }
  throw new Error("Printify is busy right now. Try again in a minute.");
}

/** The Printify store to use: PRINTIFY_SHOP_ID, or the only store on the account. */
let cachedShopId: string | null = null;
export async function printifyShopId() {
  if (process.env.PRINTIFY_SHOP_ID) return process.env.PRINTIFY_SHOP_ID;
  if (cachedShopId) return cachedShopId;
  const shops = await pfy<{ id: number; title: string; sales_channel?: string }[]>("/shops.json");
  if (shops.length === 0) throw new Error("Your Printify account has no stores yet. Add one (pick API as the sales channel).");
  const api = shops.filter((s) => s.sales_channel === "custom_integration");
  const pick = shops.length === 1 ? shops[0] : api.length === 1 ? api[0] : null;
  if (!pick) {
    const list = shops.map((s) => `${s.title} = ${s.id}`).join(", ");
    throw new Error(`You have more than one Printify store. Add PRINTIFY_SHOP_ID in Vercel with the right one: ${list}`);
  }
  cachedShopId = String(pick.id);
  return cachedShopId;
}

/* ---------- Catalog sync ---------- */

type PfyVariant = {
  id: number;
  title: string;
  price: number; // cents
  is_enabled: boolean;
  is_available?: boolean;
  options?: number[];
};
type PfyImage = { src: string; variant_ids: number[]; position?: string; is_default?: boolean };
type PfyOption = { name: string; type: string; values: { id: number; title: string }[] };
export type PfyProduct = {
  id: string;
  title: string;
  variants: PfyVariant[];
  images: PfyImage[];
  options: PfyOption[];
};

function optionValue(p: PfyProduct, v: PfyVariant, type: string) {
  const opt = p.options.find((o) => o.type === type);
  if (!opt) return null;
  return opt.values.find((val) => v.options?.includes(val.id))?.title ?? null;
}

function variantImage(p: PfyProduct, v: PfyVariant) {
  const mine = p.images.filter((img) => img.variant_ids.includes(v.id));
  return (mine.find((img) => img.is_default) ?? mine[0])?.src ?? null;
}

async function uniqueMerchSlug(base: string) {
  let slug = base;
  for (let i = 2; ; i++) {
    if (!(await prisma.merchProduct.findUnique({ where: { slug } }))) return slug;
    slug = `${base}-${i}`;
  }
}

async function saveProduct(p: PfyProduct) {
  const variants = p.variants.filter((v) => v.is_enabled);
  if (variants.length === 0) return null;

  const firstImage = (p.images.find((img) => img.is_default) ?? p.images[0])?.src ?? "";
  const existing = await prisma.merchProduct.findFirst({ where: { printifyId: p.id } });
  const product = existing
    ? await prisma.merchProduct.update({ where: { id: existing.id }, data: { name: p.title, imageUrl: firstImage, active: true } })
    : await prisma.merchProduct.create({
        data: { provider: "printify", printifyId: p.id, name: p.title, imageUrl: firstImage, slug: await uniqueMerchSlug(slugify(p.title)), published: false },
      });

  let noPrice = 0;
  const keep: number[] = [];
  for (const [i, v] of variants.entries()) {
    const hasPrice = Number.isFinite(v.price) && v.price > 0;
    if (!hasPrice) noPrice++;
    const color = optionValue(p, v, "color");
    const size = optionValue(p, v, "size");
    const data = {
      label: [color, size].filter(Boolean).join(" / ") || v.title || "One size",
      color,
      size,
      priceCents: hasPrice ? v.price : 0,
      imageUrl: variantImage(p, v),
      available: hasPrice && v.is_available !== false,
      sortOrder: i,
    };
    const hit = await prisma.merchVariant.findFirst({ where: { productId: product.id, printifyVariantId: v.id } });
    if (hit) await prisma.merchVariant.update({ where: { id: hit.id }, data });
    else await prisma.merchVariant.create({ data: { productId: product.id, printifyVariantId: v.id, ...data } });
    keep.push(v.id);
  }
  await prisma.merchVariant.updateMany({ where: { productId: product.id, printifyVariantId: { notIn: keep } }, data: { available: false } });

  return { product, added: !existing, noPrice };
}

/**
 * Copies the products from your Printify store into the site.
 * New products come in hidden so you can check them before they go live.
 * Prices come from the price you set on each variant in Printify.
 */
export async function syncPrintifyCatalog() {
  const shop = await printifyShopId();
  const list: PfyProduct[] = [];
  for (let page = 1; ; page++) {
    const res = await pfy<{ data: PfyProduct[]; last_page: number }>(`/shops/${shop}/products.json?limit=50&page=${page}`);
    list.push(...res.data);
    if (page >= res.last_page || res.data.length === 0) break;
  }

  const seen: string[] = [];
  let added = 0;
  let noPrice = 0;
  for (const p of list) {
    const r = await saveProduct(p);
    if (!r) continue;
    seen.push(p.id);
    if (r.added) added++;
    noPrice += r.noPrice;
  }

  // Products deleted in Printify come off the site.
  await prisma.merchProduct.updateMany({ where: { provider: "printify", printifyId: { notIn: seen } }, data: { active: false } });

  return { products: seen.length, added, noPrice };
}

/**
 * Printify locks a product after you press Publish on an API store until the store says it's done.
 * This syncs that one product and tells Printify it's published, with a link to its page here.
 */
export async function finishPrintifyPublish(productId: string, siteUrl: string) {
  const shop = await printifyShopId();
  const p = await pfy<PfyProduct>(`/shops/${shop}/products/${productId}.json`);
  const r = await saveProduct(p);
  if (!r) {
    await pfy(`/shops/${shop}/products/${productId}/publishing_failed.json`, {
      method: "POST",
      body: { reason: "Turn on at least one variant in Printify." },
    });
    return;
  }
  await pfy(`/shops/${shop}/products/${productId}/publishing_succeeded.json`, {
    method: "POST",
    body: { external: { id: r.product.id, handle: `${siteUrl}/shop/${r.product.slug}` } },
  });
}

/* ---------- Orders ---------- */

type PfyShipment = { carrier?: string; number?: string; url?: string; delivered_at?: string | null };
type PfyOrder = { id: string; status: string; shipments?: PfyShipment[] };

const SUBMITTING = "submitting";
const NOT_SENT = "not-sent";

/** Whether the order's originals and every print shop's part have shipped. */
export async function markShippedIfDone(orderId: string) {
  const o = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!o || o.shipped || o.items.some((i) => i.artworkId != null)) return;
  const pfDone = !o.items.some((i) => i.printfulVariantId != null) || o.printfulStatus === "fulfilled";
  const pfyDone = !o.items.some((i) => i.printifyVariantId != null) || o.printifyStatus === "fulfilled";
  if (pfDone && pfyDone) await prisma.order.update({ where: { id: o.id }, data: { shipped: true } });
}

/**
 * Sends a paid order's Printify items to Printify.
 * It never creates a second Printify order for the same order. `force` lets the dashboard retry one
 * that got stuck partway (check Printify first that the order isn't already there).
 */
export async function sendOrderToPrintify(orderId: string, opts: { force?: boolean } = {}) {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order || order.status !== "PAID") return;
  const items = order.items.filter((i) => i.printifyVariantId != null && i.printifyProductId);
  if (items.length === 0) return;
  const settings = await getSettings();

  // Already in Printify: the only thing left to do is push it to production.
  if (order.printifyOrderId) {
    if (!(opts.force || settings.printifyAutoConfirm) || !["on-hold", "pending"].includes(order.printifyStatus ?? "")) return;
    try {
      const shop = await printifyShopId();
      await pfy(`/shops/${shop}/orders/${order.printifyOrderId}/send_to_production.json`, { method: "POST" });
      await prisma.order.update({ where: { id: order.id }, data: { printifyStatus: "sending-to-production", printifyError: null } });
    } catch (e) {
      await prisma.order.update({ where: { id: order.id }, data: { printifyError: errorText(e) } });
    }
    return;
  }

  // Claim the order so two webhook deliveries can't each create a Printify order.
  const allowed = opts.force ? [NOT_SENT, SUBMITTING] : [NOT_SENT];
  const claim = await prisma.order.updateMany({
    where: { id: order.id, printifyOrderId: null, OR: [{ printifyStatus: null }, { printifyStatus: { in: allowed } }] },
    data: { printifyStatus: SUBMITTING },
  });
  if (claim.count === 0) return;

  const s = (order.shipping ?? {}) as ShippingDetails;
  const a = s.address ?? {};
  try {
    if (!a.line1 || !a.city || !a.postal_code) throw new Error("This order has no full shipping address.");
    const fullName = (s.name || order.name || "Customer").trim();
    const space = fullName.indexOf(" ");
    const shop = await printifyShopId();

    const created = await pfy<{ id: string }>(`/shops/${shop}/orders.json`, {
      method: "POST",
      body: {
        external_id: order.id,
        label: `Nowstheplace ${order.id.slice(-8)}`,
        line_items: items.map((i) => ({ product_id: i.printifyProductId, variant_id: i.printifyVariantId, quantity: i.quantity })),
        shipping_method: 1, // standard
        send_shipping_notification: false,
        address_to: {
          first_name: space > 0 ? fullName.slice(0, space) : fullName,
          last_name: space > 0 ? fullName.slice(space + 1) : "",
          email: order.email || undefined,
          phone: order.phone || undefined,
          country: a.country || "US",
          region: a.state || "",
          address1: a.line1,
          address2: a.line2 || "",
          city: a.city,
          zip: a.postal_code,
        },
      },
    });
    await prisma.order.update({ where: { id: order.id }, data: { printifyOrderId: created.id, printifyStatus: "on-hold", printifyError: null } });

    if (settings.printifyAutoConfirm) {
      await pfy(`/shops/${shop}/orders/${created.id}/send_to_production.json`, { method: "POST" });
      await prisma.order.update({ where: { id: order.id }, data: { printifyStatus: "sending-to-production" } });
    }
  } catch (e) {
    const message = errorText(e);
    console.error("Printify order failed", order.id, message);
    const fresh = await prisma.order.findUnique({ where: { id: order.id }, select: { printifyOrderId: true } });
    await prisma.order.update({
      where: { id: order.id },
      // If the order was made but production failed, keep it; otherwise let it be sent again.
      data: { printifyError: message, ...(fresh?.printifyOrderId ? {} : { printifyStatus: NOT_SENT }) },
    });
  }
}

/** Pulls the latest status and tracking numbers for an order from Printify. */
export async function refreshPrintifyOrder(orderId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order?.printifyOrderId) return;
  const shop = await printifyShopId();
  const result = await pfy<PfyOrder>(`/shops/${shop}/orders/${order.printifyOrderId}.json`);
  const tracking: Tracking = (result.shipments ?? []).map((sh) => ({ carrier: sh.carrier, number: sh.number, url: sh.url }));
  await prisma.order.update({
    where: { id: order.id },
    data: {
      printifyStatus: result.status,
      printifyTracking: tracking as unknown as Prisma.InputJsonValue,
      ...(["canceled", "has-issues", "had-issues"].includes(result.status) ? {} : { printifyError: null }),
    },
  });
  await markShippedIfDone(order.id);
}

const TOPICS = [
  "order:updated",
  "order:sent-to-production",
  "order:shipment:created",
  "order:shipment:delivered",
  "product:updated",
  "product:deleted",
  "product:publish:started",
];

/** Tells Printify where to send order, shipping and product updates. Replaces earlier ones from this site. */
export async function registerPrintifyWebhooks(siteUrl: string) {
  const secret = process.env.PRINTIFY_WEBHOOK_SECRET;
  if (!secret) throw new Error("Add PRINTIFY_WEBHOOK_SECRET in Vercel first, then redeploy.");
  const shop = await printifyShopId();
  const url = `${siteUrl}/api/printify/webhook/${secret}`;
  const host = new URL(siteUrl).host;

  const existing = await pfy<{ id: string; topic: string; url: string }[]>(`/shops/${shop}/webhooks.json`);
  for (const w of existing) {
    if (TOPICS.includes(w.topic) || w.url.includes("/api/printify/webhook/")) {
      await pfy(`/shops/${shop}/webhooks/${w.id}.json?host=${encodeURIComponent(host)}`, { method: "DELETE" }).catch(() => {});
    }
  }
  for (const topic of TOPICS) {
    await pfy(`/shops/${shop}/webhooks.json`, { method: "POST", body: { topic, url } });
  }
}

function errorText(e: unknown) {
  return (e instanceof Error ? e.message : String(e)).slice(0, 500);
}
