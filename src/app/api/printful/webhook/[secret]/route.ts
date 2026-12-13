import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { refreshPrintfulOrder, syncPrintfulCatalog } from "@/lib/printful";

// Printful posts here when a package ships, an order fails or is canceled, or a product changes.
// Printful doesn't sign its webhooks, so the address carries a secret, and nothing in the
// message is trusted: we only use it as a nudge to re-read the order from Printful's API.

function secretMatches(given: string) {
  const secret = process.env.PRINTFUL_WEBHOOK_SECRET;
  if (!secret) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request, { params }: { params: { secret: string } }) {
  if (!secretMatches(params.secret)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = (await req.json().catch(() => null)) as {
    type?: string;
    data?: { order?: { id?: number; external_id?: string } };
  } | null;
  const type = body?.type ?? "";

  try {
    if (type.startsWith("product_")) {
      await syncPrintfulCatalog();
      revalidatePath("/", "layout");
    }

    const o = body?.data?.order;
    const order = o?.external_id
      ? await prisma.order.findUnique({ where: { id: o.external_id } })
      : typeof o?.id === "number"
        ? await prisma.order.findFirst({ where: { printfulOrderId: BigInt(o.id) } })
        : null;
    if (order) await refreshPrintfulOrder(order.id);
  } catch (e) {
    console.error("Printful webhook", type, e);
  }
  return NextResponse.json({ received: true });
}
