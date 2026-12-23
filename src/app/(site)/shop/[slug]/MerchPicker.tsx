"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { MAX_QTY, useCart } from "@/components/cart";
import { formatPrice } from "@/lib/format";

type Variant = { id: string; label: string; color: string | null; size: string | null; priceCents: number; imageUrl: string | null };
type Product = { slug: string; name: string; description: string; imageUrl: string };

const uniq = (xs: (string | null)[]) => Array.from(new Set(xs.filter((x): x is string => Boolean(x))));

export function MerchPicker({ product, variants, children }: { product: Product; variants: Variant[]; children?: React.ReactNode }) {
  const { add, ready } = useCart();
  const colors = useMemo(() => uniq(variants.map((v) => v.color)), [variants]);
  const sizes = useMemo(() => uniq(variants.map((v) => v.size)), [variants]);
  // Two dropdowns when every variant has a color and a size, otherwise one list of options.
  const split = variants.every((v) => v.color && v.size) && (colors.length > 1 || sizes.length > 1);

  const [color, setColor] = useState(variants[0].color ?? "");
  const [size, setSize] = useState(variants[0].size ?? "");
  const [pickedId, setPickedId] = useState(variants[0].id);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  const variant = split ? variants.find((v) => v.color === color && v.size === size) : variants.find((v) => v.id === pickedId);
  const image = variant?.imageUrl || variants.find((v) => v.color === color)?.imageUrl || product.imageUrl;

  function addToCart() {
    if (!variant) return;
    add({
      kind: "merch",
      id: variant.id,
      slug: product.slug,
      title: product.name,
      variantLabel: variant.label,
      priceCents: variant.priceCents,
      imageUrl: variant.imageUrl || product.imageUrl,
      qty,
    });
    setAdded(true);
  }

  const change = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setAdded(false);
  };

  return (
    <article className="detail">
      <div className="frame">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt={`${product.name}${variant ? `, ${variant.label}` : ""}`} style={{ width: "100%", height: "auto", display: "block" }} />
      </div>
      <aside>
        <span className="mono" style={{ color: "var(--graphite)" }}>Merch</span>
        <h1>{product.name}</h1>

        <div className="picker">
          {split ? (
            <>
              {colors.length > 1 && (
                <div className="field">
                  <label htmlFor="color">Color</label>
                  <select id="color" value={color} onChange={(e) => change(setColor)(e.target.value)}>
                    {colors.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </div>
              )}
              {sizes.length > 1 && (
                <div className="field">
                  <label htmlFor="size">Size</label>
                  <select id="size" value={size} onChange={(e) => change(setSize)(e.target.value)}>
                    {sizes.map((s) => {
                      const exists = variants.some((v) => v.size === s && v.color === color);
                      return <option key={s} value={s} disabled={!exists}>{s}{exists ? "" : " (not available)"}</option>;
                    })}
                  </select>
                </div>
              )}
            </>
          ) : (
            variants.length > 1 && (
              <div className="field">
                <label htmlFor="option">Option</label>
                <select id="option" value={pickedId} onChange={(e) => change(setPickedId)(e.target.value)}>
                  {variants.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
                </select>
              </div>
            )
          )}
          <div className="field" style={{ maxWidth: 120 }}>
            <label htmlFor="qty">Quantity</label>
            <select id="qty" value={qty} onChange={(e) => change(setQty)(Number(e.target.value))}>
              {Array.from({ length: MAX_QTY }, (_, n) => n + 1).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
        </div>

        <p className="bigprice">{variant ? formatPrice(variant.priceCents) : "Not available in that combination"}</p>
        {added ? (
          <Link className="btn block ghost" href="/cart">Added · Go to cart</Link>
        ) : (
          <button className="btn block" type="button" onClick={addToCart} disabled={!ready || !variant}>
            Add to cart
          </button>
        )}
        <p className="mono" style={{ color: "var(--graphite)", marginTop: 12 }}>
          Printed just for you when you order, and shipped free.
        </p>

        {product.description && <p className="desc" style={{ marginTop: 28 }}>{product.description}</p>}
        {children}
      </aside>
    </article>
  );
}
