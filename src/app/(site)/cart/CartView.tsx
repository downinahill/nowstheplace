"use client";

import Link from "next/link";
import { useState } from "react";
import { MAX_QTY, hrefOf, isMerch, qtyOf, useCart } from "@/components/cart";
import { formatPrice } from "@/lib/format";

export function CartView({ shippingCents }: { shippingCents: number }) {
  const { items, remove, setQty, ready } = useCart();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!ready) return null;
  if (items.length === 0) {
    return (
      <div>
        <p className="prose">Your cart is empty.</p>
        <p style={{ marginTop: 24, display: "flex", gap: 12, flexWrap: "wrap" }}>
          <Link className="btn" href="/work?show=available">See available work</Link>
          <Link className="btn ghost" href="/shop">Shop merch</Link>
        </p>
      </div>
    );
  }

  const subtotal = items.reduce((s, i) => s + i.priceCents * qtyOf(i), 0);
  // The flat shipping rate covers originals. Merch shipping is built into its price.
  const hasOriginals = items.some((i) => !isMerch(i));
  const shipping = hasOriginals ? shippingCents : 0;

  async function checkout() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: items.filter((i) => !isMerch(i)).map((i) => i.id),
          merch: items.filter(isMerch).map((i) => ({ id: i.id, qty: qtyOf(i) })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        // Drop pieces that sold or went on hold since they were added.
        (data.unavailable as string[] | undefined)?.forEach((id) => remove(id));
        (data.unavailableMerch as string[] | undefined)?.forEach((id) => remove(id));
        throw new Error(data.error || "Checkout didn't start. Try again.");
      }
      window.location.href = data.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Checkout didn't start. Try again.");
      setBusy(false);
    }
  }

  return (
    <div style={{ maxWidth: 820 }}>
      {items.map((i) => (
        <div className="cart-line" key={i.id}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={i.imageUrl} alt="" width={96} height={96} style={{ objectFit: "cover", aspectRatio: "1" }} />
          <div>
            <Link href={hrefOf(i)} style={{ fontStyle: "italic", fontSize: 19 }}>{i.title}</Link>
            {i.variantLabel && <div className="mono" style={{ color: "var(--graphite)" }}>{i.variantLabel}</div>}
            <div style={{ display: "flex", gap: 14, alignItems: "center", marginTop: 4 }}>
              {isMerch(i) && (
                <label className="mono" style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  Qty
                  <select value={qtyOf(i)} onChange={(e) => setQty(i.id, Number(e.target.value))} aria-label={`Quantity of ${i.title}`}>
                    {Array.from({ length: MAX_QTY }, (_, n) => n + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
              )}
              <button className="linkish" onClick={() => remove(i.id)}>Remove</button>
            </div>
          </div>
          <span className="mono">{formatPrice(i.priceCents * qtyOf(i))}</span>
        </div>
      ))}
      <div className="totals">
        <div><span>Subtotal</span><span className="mono">{formatPrice(subtotal)}</span></div>
        <div>
          <span>{hasOriginals ? "Insured shipping" : "Shipping"}</span>
          <span className="mono">{shipping > 0 ? formatPrice(shipping) : "Free"}</span>
        </div>
        <div className="grand"><span>Total</span><span className="mono">{formatPrice(subtotal + shipping)}</span></div>
      </div>
      {error && <p className="notice error" style={{ marginBottom: 16 }}>{error}</p>}
      <div style={{ maxWidth: 420, marginLeft: "auto" }}>
        <button className="btn block" onClick={checkout} disabled={busy}>
          {busy ? "Opening secure checkout…" : "Check out"}
        </button>
        <p className="mono" style={{ color: "var(--graphite)", marginTop: 10, textAlign: "center" }}>
          Payment handled by Stripe
        </p>
      </div>
    </div>
  );
}
