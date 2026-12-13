import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { slugify } from "./format";
import { getSettings } from "./settings";

/*
 * Printful connection.
 *
 * Env vars (Vercel → Settings → Environment Variables):
 *   PRINTFUL_API_TOKEN      private token from developers.printful.com (required)
 *   PRINTFUL_STORE_ID       only needed if your token is account-level
 *   PRINTFUL_WEBHOOK_SECRET any long random string; makes the shipping-update address private
 */

const API = "https://api.printful.com";

export function printfulConfigured() {
  return Boolean(process.env.PRINTFUL_API_TOKEN);
}

type PfResponse<T> = { code: number; result: T; paging?: { total: number; offset: number; limit: number }; error?: { message?: string } };

async function pf<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<PfResponse<T>> {
  const token = process.env.PRINTFUL_API_TOKEN;
  if (!token) throw new Error("PRINTFUL_API_TOKEN is not set in Vercel.");
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  if (process.env.PRINTFUL_STORE_ID) headers["X-PF-Store-Id"] = process.env.PRINTFUL_STORE_ID;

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
    const json = (await res.json().catch(() => null)) as PfResponse<T> | null;
    if (!res.ok || !json) {
      const raw = json?.error?.message ?? (json as { result?: unknown } | null)?.result ?? res.statusText;
      throw new Error(`Printful: ${typeof raw === "string" ? raw : JSON.stringify(raw)}`);
    }
    return json;
  }
  throw new Error("Printful is busy right now. Try again in a minute.");
}

/* ---------- Catalog sync ---------- */

type PfFile = { type?: string; preview_url?: string | null; thumbnail_url?: string | null };
type PfSyncVariant = {
  id: number;
  name: string;
  retail_price: string | null;
  size?: string | null;
  color?: string | null;
  synced?: boolean;
  is_ignored?: boolean;
  availability_status?: string | null;
  files?: PfFile[];
  product?: { image?: string | null; name?: string | null };
};
type PfSyncProduct = { id: number; name: string; thumbnail_url?: string | null; is_ignored?: boolean };

const UNAVAILABLE = new Set(["discontinued", "out_of_stock", "temporary_out_of_stock"]);

function variantImage(v: PfSyncVariant) {
  const preview = v.files?.find((f) => f.type === "preview");
  return preview?.preview_url || preview?.thumbnail_url || v.product?.image || null;
}

function variantLabel(v: PfSyncVariant, productName: string) {
  const parts = [v.color, v.size].filter((x): x is string => Boolean(x && x.trim()));
  if (parts.length) return parts.join(" / ");
  // Printful names variants like "Product name - Black / M".
  const rest = v.name.startsWith(productName) ? v.name.slice(productName.length).replace(/^\s*[-–]\s*/, "") : v.name;
  return rest.trim() || "One size";
}

async function uniqueMerchSlug(base: string) {
  let slug = base;
  for (let i = 2; ; i++) {
    if (!(await prisma.merchProduct.findUnique({ where: { slug } }))) return slug;
    slug = `${base}-${i}`;
  }
}

/**
 * Copies the products from your Printful store into the site.
 * New products come in hidden so you can check them before they go live.
 * Prices come from the "retail price" you set on each variant in Printful.
 */
export async function syncPrintfulCatalog() {
  const list: PfSyncProduct[] = [];
  for (let offset = 0; ; offset += 100) {
    const page = await pf<PfSyncProduct[]>(`/store/products?offset=${offset}&limit=100`);
    list.push(...page.result);
    if (!page.paging || offset + 100 >= page.paging.total || page.result.length === 0) break;
  }

  const seen: number[] = [];
  let added = 0;
  let noPrice = 0;

  for (const item of list) {
    if (item.is_ignored) continue;
    const { result } = await pf<{ sync_product: PfSyncProduct; sync_variants: PfSyncVariant[] }>(`/store/products/${item.id}`);
    const sp = result.sync_product;
    const variants = result.sync_variants.filter((v) => !v.is_ignored);
    if (variants.length === 0) continue;
    seen.push(sp.id);

    const firstImage = variants.map(variantImage).find(Boolean) || sp.thumbnail_url || "";
    const existing = await prisma.merchProduct.findUnique({ where: { printfulId: BigInt(sp.id) } });
    const product = existing
      ? await prisma.merchProduct.update({ where: { id: existing.id }, data: { name: sp.name, imageUrl: firstImage, active: true } })
      : await prisma.merchProduct.create({
          data: { printfulId: BigInt(sp.id), name: sp.name, imageUrl: firstImage, slug: await uniqueMerchSlug(slugify(sp.name)), published: false },
        });
    if (!existing) added++;

    const keep: bigint[] = [];
    for (const [i, v] of variants.entries()) {
      const priceCents = Math.round(parseFloat(v.retail_price ?? "") * 100);
      const hasPrice = Number.isFinite(priceCents) && priceCents > 0;
      if (!hasPrice) noPrice++;
      const data = {
        productId: product.id,
        label: variantLabel(v, sp.name),
        color: v.color || null,
        size: v.size || null,
        priceCents: hasPrice ? priceCents : 0,
        imageUrl: variantImage(v),
        available: hasPrice && v.synced !== false && !UNAVAILABLE.has(v.availability_status ?? ""),
        sortOrder: i,
      };
      const pfvId = BigInt(v.id);
      await prisma.merchVariant.upsert({ where: { printfulVariantId: pfvId }, create: { printfulVariantId: pfvId, ...data }, update: data });
      keep.push(pfvId);
    }
    await prisma.merchVariant.updateMany({ where: { productId: product.id, printfulVariantId: { notIn: keep } }, data: { available: false } });
  }

  // Products deleted in Printful come off the site.
  await prisma.merchProduct.updateMany({ where: { printfulId: { notIn: seen.map((id) => BigInt(id)) } }, data: { active: false } });

  return { products: seen.length, added, noPrice };
}

/* ---------- Orders ---------- */

export type ShippingDetails = {
  name?: string;
  address?: { line1?: string; line2?: string | null; city?: string; state?: string; postal_code?: string; country?: string };
};

export type Tracking = { carrier?: string; number?: string; url?: string }[];

type PfShipment = { carrier?: string; service?: string; tracking_number?: string | number; tracking_url?: string };
type PfOrder = { id: number; status: string; shipments?: PfShipment[] };

/** Sends a paid order's merch to Printful. Safe to call again: it updates the same Printful order. */
export async function sendOrderToPrintful(orderId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order || order.status !== "PAID") return;
  const items = order.items.filter((i) => i.printfulVariantId != null);
  if (items.length === 0) return;
  // Once Printful has started on it, don't touch it again.
  if (order.printfulOrderId && order.printfulStatus && !["draft", "failed"].includes(order.printfulStatus)) return;

  const s = (order.shipping ?? {}) as ShippingDetails;
  const a = s.address ?? {};
  try {
    if (!a.line1 || !a.city || !a.postal_code) throw new Error("This order has no full shipping address.");
    const settings = await getSettings();
    const { result } = await pf<PfOrder>(`/orders?confirm=${settings.printfulAutoConfirm}&update_existing=true`, {
      method: "POST",
      body: {
        external_id: order.id,
        shipping: "STANDARD",
        recipient: {
          name: s.name || order.name || "Customer",
          address1: a.line1,
          address2: a.line2 || undefined,
          city: a.city,
          state_code: a.state || undefined,
          country_code: a.country || "US",
          zip: a.postal_code,
          phone: order.phone || undefined,
          email: order.email || undefined,
        },
        items: items.map((i) => ({
          sync_variant_id: Number(i.printfulVariantId), // BigInt can't go into JSON
          quantity: i.quantity,
          retail_price: (i.priceCents / 100).toFixed(2),
          name: i.title,
        })),
      },
    });
    await prisma.order.update({
      where: { id: order.id },
      data: { printfulOrderId: BigInt(result.id), printfulStatus: result.status, printfulError: null },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error("Printful order failed", order.id, message);
    await prisma.order.update({ where: { id: order.id }, data: { printfulError: message.slice(0, 500) } });
  }
}

/** Pulls the latest status and tracking numbers for an order from Printful. */
export async function refreshPrintfulOrder(orderId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order || (!order.printfulOrderId && !order.items.some((i) => i.printfulVariantId != null))) return;

  const { result } = await pf<PfOrder>(`/orders/@${order.id}`);
  const tracking: Tracking = (result.shipments ?? []).map((sh) => ({
    carrier: sh.carrier,
    number: sh.tracking_number != null ? String(sh.tracking_number) : undefined,
    url: sh.tracking_url,
  }));
  const merchOnly = order.items.every((i) => i.artworkId == null);
  await prisma.order.update({
    where: { id: order.id },
    data: {
      printfulOrderId: BigInt(result.id),
      printfulStatus: result.status,
      tracking: tracking as unknown as Prisma.InputJsonValue,
      ...(result.status !== "failed" ? { printfulError: null } : {}),
      ...(merchOnly && result.status === "fulfilled" ? { shipped: true } : {}),
    },
  });
}

/**
 * Tells Printful where to send shipping and product updates.
 * Printful keeps one webhook address per store, so this replaces any earlier one.
 */
export async function registerPrintfulWebhook(siteUrl: string) {
  const secret = process.env.PRINTFUL_WEBHOOK_SECRET;
  if (!secret) throw new Error("Add PRINTFUL_WEBHOOK_SECRET in Vercel first, then redeploy.");
  await pf("/webhooks", {
    method: "POST",
    body: {
      url: `${siteUrl}/api/printful/webhook/${secret}`,
      types: ["package_shipped", "package_returned", "order_failed", "order_canceled", "order_put_hold", "order_remove_hold", "product_synced", "product_updated", "product_deleted"],
    },
  });
}
