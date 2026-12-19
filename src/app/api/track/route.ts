import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE, verifySessionValue } from "@/lib/session";

const BOTS = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|monitor/i;

export async function POST(req: NextRequest) {
  const ua = req.headers.get("user-agent") ?? "";
  if (!ua || BOTS.test(ua)) return new NextResponse(null, { status: 204 });

  // Your own visits while logged in to the dashboard don't count.
  if (await verifySessionValue(req.cookies.get(SESSION_COOKIE)?.value).catch(() => false)) {
    return new NextResponse(null, { status: 204 });
  }

  let body: { path?: unknown; referrer?: unknown };
  try {
    body = await req.json();
  } catch {
    return new NextResponse(null, { status: 204 });
  }
  const path = typeof body.path === "string" && body.path.startsWith("/") ? body.path.slice(0, 200) : null;
  if (!path || path.startsWith("/admin")) return new NextResponse(null, { status: 204 });
  const referrer =
    typeof body.referrer === "string" ? body.referrer.toLowerCase().replace(/^www\./, "").replace(/^(l|lm|m)\.facebook\.com$/, "facebook.com").replace(/^l\.instagram\.com$/, "instagram.com").slice(0, 100) : "";

  // A daily-changing hash counts unique visitors without storing IP addresses.
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  const day = new Date().toISOString().slice(0, 10);
  const visitor = createHash("sha256").update(`${process.env.SESSION_SECRET ?? ""}|${day}|${ip}|${ua}`).digest("hex").slice(0, 24);
  const country = (req.headers.get("x-vercel-ip-country") ?? "").slice(0, 2);

  try {
    await prisma.pageView.create({ data: { path, referrer, country, visitor } });
  } catch {}
  return new NextResponse(null, { status: 204 });
}
