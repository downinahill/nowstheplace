"use client";

import { useState } from "react";
import { sendCommissionRequest } from "./actions";

const MAX_PHOTOS = 3;

/** Shrinks a phone photo in the browser (max 1600px JPEG) so three of them fit in one upload. */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't read that image"))), "image/jpeg", 0.85));
}

export function CommissionForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [previews, setPreviews] = useState<string[]>([]);

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length > MAX_PHOTOS) setError(`Only the first ${MAX_PHOTOS} photos will be sent.`);
    else setError(null);
    setPreviews(files.slice(0, MAX_PHOTOS).map((f) => URL.createObjectURL(f)));
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData(e.currentTarget);
      const picked = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, MAX_PHOTOS);
      fd.delete("photos");
      for (const [i, f] of picked.entries()) fd.append("photos", await shrink(f), `photo-${i + 1}.jpg`);
      const r = await sendCommissionRequest(fd);
      if (r.ok) setDone(true);
      else setError(r.error ?? "Something went wrong. Try again.");
    } catch {
      setError("Something went wrong. Try again, or send fewer photos.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return <p className="notice">Thanks, your request is in. I'll get back to you by email to talk it through.</p>;
  }

  return (
    <form onSubmit={onSubmit} className="form">
      <div style={{ position: "absolute", left: "-9999px" }} aria-hidden="true">
        <label htmlFor="website">Leave this empty</label>
        <input id="website" name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="row2">
        <div className="field">
          <label htmlFor="name">Your name</label>
          <input id="name" name="name" required autoComplete="name" />
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" />
        </div>
      </div>

      <div className="field">
        <label htmlFor="subject">What would you like made?</label>
        <input id="subject" name="subject" required placeholder="A portrait of my dog, our wedding photo, a band poster…" />
      </div>

      <div className="row2">
        <div className="field">
          <label htmlFor="medium">Medium</label>
          <select id="medium" name="medium" defaultValue="">
            <option value="">Not sure / your call</option>
            <option>Graphite / pencil</option>
            <option>Color</option>
            <option>Digital</option>
            <option>Other (say below)</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="size">Size</label>
          <input id="size" name="size" placeholder="e.g. 11×14 in" />
        </div>
      </div>

      <div className="row2">
        <div className="field">
          <label htmlFor="budget">Budget</label>
          <input id="budget" name="budget" placeholder="e.g. $300–500" />
        </div>
        <div className="field">
          <label htmlFor="deadline">Needed by</label>
          <input id="deadline" name="deadline" placeholder="A date, or “no rush”" />
        </div>
      </div>

      <div className="field">
        <label htmlFor="details">Details</label>
        <textarea id="details" name="details" placeholder="Anything that helps: who or what it is, the mood, colors, whether it's a gift…" />
      </div>

      <div className="field">
        <label htmlFor="photos">Reference photos (up to {MAX_PHOTOS})</label>
        <input id="photos" name="photos" type="file" accept="image/*" multiple onChange={onPick} />
        {previews.length > 0 && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {previews.map((src) => <img key={src} src={src} alt="" style={{ width: 90, height: 90, objectFit: "cover", border: "1px solid var(--rule)" }} />)}
          </div>
        )}
        <span className="hint">Clear, well-lit photos work best.</span>
      </div>

      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 16 }}>
        <input type="checkbox" name="rights" required style={{ marginTop: 5 }} />
        <span>
          These photos are mine, or I have permission to use them. The finished piece is made just for me; it won't be
          sold as prints or merch without my OK.
        </span>
      </label>

      {error && <p className="notice error">{error}</p>}
      <div>
        <button className="btn" type="submit" disabled={busy}>{busy ? "Sending…" : "Send request"}</button>
      </div>
    </form>
  );
}
