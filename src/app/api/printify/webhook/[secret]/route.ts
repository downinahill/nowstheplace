import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { siteUrl } from "@/lib/stripe";
import { finishPrintifyPublish, refreshPrintifyOrder, syncPrintifyCatalog } from "@/lib/printify";

// Printify posts here when an order changes or ships, or a product changes.
// The address carries a secret, and nothing in the message is trusted: it's only a nudge
// to re-read the order or product from Printify's API.

export const maxDuration = 60;

function secretMatches(given: string) {
  const secret = process.env.PRINTIFY_WEBHOOK_SECRET;
  if (!secret) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request, { params }: { params: { secret: string } }) {
  if (!secretMatches(params.secret)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = (await req.json().catch(() => null)) as { type?: string; resource?: { id?: string; type?: string } } | null;
  const type = body?.type ?? "";
  const id = body?.resource?.id;

  try {
    if (type === "product:publish:started" && id) {
      await finishPrintifyPublish(id, siteUrl());
      revalidatePath("/", "layout");
    } else if (type.startsWith("product:")) {
      await syncPrintifyCatalog();
      revalidatePath("/", "layout");
    } else if (type.startsWith("order:") && id) {
      const order = await prisma.order.findFirst({ where: { printifyOrderId: String(id) } });
      if (order) await refreshPrintifyOrder(order.id);
    }
  } catch (e) {
    console.error("Printify webhook", type, e);
  }
  return NextResponse.json({ received: true });
}
