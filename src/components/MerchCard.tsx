import Link from "next/link";
import type { MerchProduct } from "@prisma/client";
import { formatPrice } from "@/lib/format";

export function MerchCard({ product }: { product: MerchProduct & { variants: { priceCents: number }[] } }) {
  const prices = product.variants.map((v) => v.priceCents);
  const low = Math.min(...prices);
  const varies = prices.some((c) => c !== low);
  return (
    <Link href={`/shop/${product.slug}`} className="piece">
      <div className="frame">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={product.imageUrl} alt={product.name} loading="lazy" style={{ width: "100%", height: "auto", display: "block" }} />
      </div>
      <div className="label">
        <span className="no">{product.wallArt ? "Print" : "Merch"}</span>
        <span className="price">{varies ? `From ${formatPrice(low)}` : formatPrice(low)}</span>
        <span className="title">{product.name}</span>
      </div>
    </Link>
  );
}
