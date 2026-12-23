"use client";

import { useRef } from "react";
import { shrink } from "@/components/ArtworkForm";
import { useAction } from "@/components/useAction";
import { addCommissionExample, saveCommissionInfo, type MerchActionState } from "../../actions";

function Result({ r }: { r: MerchActionState | null }) {
  if (r?.error) return <p className="notice error">{r.error}</p>;
  if (r?.ok) return <p className="notice">{r.ok}</p>;
  return null;
}

export function CommissionInfoForm({ pricing, turnaround }: { pricing: string; turnaround: string }) {
  const { pending, result, onSubmit } = useAction(saveCommissionInfo);
  return (
    <form onSubmit={onSubmit} className="form">
      <div className="field">
        <label htmlFor="commissionPricing">Pricing</label>
        <textarea id="commissionPricing" name="commissionPricing" defaultValue={pricing} style={{ minHeight: 90 }} placeholder="Your starting price for each size" />
      </div>
      <div className="field">
        <label htmlFor="commissionTurnaround">Turnaround</label>
        <input id="commissionTurnaround" name="commissionTurnaround" defaultValue={turnaround} placeholder="How long a piece usually takes" />
        <span className="hint">Anything left empty stays off the page.</span>
      </div>
      <Result r={result} />
      <div><button className="btn" disabled={pending}>{pending ? "Saving…" : "Save"}</button></div>
    </form>
  );
}

export function ExampleForm() {
  const ref = useRef<HTMLFormElement>(null);
  const { pending, result, onSubmit } = useAction(async (fd: FormData): Promise<MerchActionState> => {
    const file = fd.get("image");
    if (!(file instanceof File) || file.size === 0) return { error: "Add a photo." };
    const { blob, width, height } = await shrink(file);
    fd.set("image", new File([blob], "example.jpg", { type: "image/jpeg" }));
    fd.set("imageWidth", String(width));
    fd.set("imageHeight", String(height));
    const r = await addCommissionExample(fd);
    if (r.ok) ref.current?.reset();
    return r;
  });
  return (
    <form ref={ref} onSubmit={onSubmit} className="form">
      <div className="field"><label htmlFor="ex-image">Photo</label><input id="ex-image" name="image" type="file" accept="image/*" required /></div>
      <div className="field"><label htmlFor="ex-title">Title</label><input id="ex-title" name="title" placeholder="Portrait of a dog" required /></div>
      <div className="field"><label htmlFor="ex-note">Note (optional)</label><input id="ex-note" name="note" placeholder="Graphite, 11 × 14 in" /></div>
      <Result r={result} />
      <div><button className="btn" disabled={pending}>{pending ? "Uploading…" : "Add example"}</button></div>
    </form>
  );
}
