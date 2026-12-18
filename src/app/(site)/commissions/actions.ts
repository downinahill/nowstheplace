"use server";

import { put } from "@vercel/blob";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";

export type CommissionState = { ok: boolean; error?: string };

const MAX_PHOTOS = 3;

export async function sendCommissionRequest(form: FormData): Promise<CommissionState> {
  // Simple bot trap: real people never see or fill the "website" field.
  if (String(form.get("website") || "")) return { ok: true };

  const settings = await getSettings();
  if (!settings.commissionsOpen) return { ok: false, error: "Commissions are closed right now. Check back soon." };

  const get = (k: string, max: number) => String(form.get(k) || "").trim().slice(0, max);
  const name = get("name", 120);
  const email = get("email", 200);
  const subject = get("subject", 300);
  const details = get("details", 5000);

  if (!name || !subject) return { ok: false, error: "Add your name and what you'd like made." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "That email address doesn't look right." };
  if (form.get("rights") !== "on") return { ok: false, error: "Please confirm the reference photos are yours to share." };

  const files = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, MAX_PHOTOS);
  if (files.some((f) => !f.type.startsWith("image/"))) return { ok: false, error: "Reference photos need to be images." };
  if (files.length && !process.env.BLOB_READ_WRITE_TOKEN) return { ok: false, error: "Photo uploads aren't working right now. Send the request without photos and attach them when you reply." };

  const stamp = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  const photoUrls: string[] = [];
  for (const [i, f] of files.entries()) {
    const blob = await put(`commissions/${stamp}-${i + 1}.jpg`, f, { access: "public", contentType: f.type || "image/jpeg" });
    photoUrls.push(blob.url);
  }

  await prisma.commissionRequest.create({
    data: {
      name,
      email,
      subject,
      medium: get("medium", 120),
      size: get("size", 120),
      budget: get("budget", 120),
      deadline: get("deadline", 120),
      details,
      photoUrls,
    },
  });
  return { ok: true };
}
