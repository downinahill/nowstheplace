"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export const MAX_QTY = 10;

/**
 * An original (kind missing or "art": one of a kind, quantity always 1)
 * or a merch variant (kind "merch": made by Printful, any quantity).
 * Carts saved before merch existed have no `kind`, so they read as originals.
 */
export type CartItem = {
  kind?: "art" | "merch";
  id: string; // artwork id, or merch variant id
  slug: string;
  title: string;
  variantLabel?: string;
  priceCents: number;
  imageUrl: string;
  qty?: number;
};

export const isMerch = (i: CartItem) => i.kind === "merch";
export const qtyOf = (i: CartItem) => (isMerch(i) ? Math.max(1, Math.min(MAX_QTY, i.qty ?? 1)) : 1);
export const hrefOf = (i: CartItem) => (isMerch(i) ? `/shop/${i.slug}` : `/work/${i.slug}`);

type CartCtx = {
  items: CartItem[];
  ready: boolean;
  add: (item: CartItem) => void;
  setQty: (id: string, qty: number) => void;
  remove: (id: string) => void;
  clear: () => void;
  has: (id: string) => boolean;
};

const Ctx = createContext<CartCtx | null>(null);
const KEY = "ntp-cart";

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setItems(JSON.parse(raw));
    } catch {}
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(items));
    } catch {}
  }, [items, ready]);

  // Originals are one of a kind, so each piece can only be in the cart once.
  // Adding merch that's already in the cart bumps its quantity instead.
  const add = useCallback(
    (item: CartItem) =>
      setItems((cur) => {
        const hit = cur.find((i) => i.id === item.id);
        if (!hit) return [...cur, isMerch(item) ? { ...item, qty: qtyOf(item) } : item];
        if (!isMerch(hit)) return cur;
        return cur.map((i) => (i.id === item.id ? { ...i, qty: Math.min(MAX_QTY, qtyOf(i) + qtyOf(item)) } : i));
      }),
    [],
  );
  const setQty = useCallback(
    (id: string, qty: number) =>
      setItems((cur) => cur.map((i) => (i.id === id && isMerch(i) ? { ...i, qty: Math.max(1, Math.min(MAX_QTY, Math.floor(qty) || 1)) } : i))),
    [],
  );
  const remove = useCallback((id: string) => setItems((cur) => cur.filter((i) => i.id !== id)), []);
  const clear = useCallback(() => setItems([]), []);
  const has = useCallback((id: string) => items.some((i) => i.id === id), [items]);

  const value = useMemo(() => ({ items, ready, add, setQty, remove, clear, has }), [items, ready, add, setQty, remove, clear, has]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart must be used inside CartProvider");
  return c;
}

export function CartCount() {
  const { items, ready } = useCart();
  const n = items.reduce((s, i) => s + qtyOf(i), 0);
  return <>Cart{ready && n > 0 ? ` (${n})` : ""}</>;
}

export function ClearCartOnMount() {
  const { clear } = useCart();
  useEffect(() => clear(), [clear]);
  return null;
}
