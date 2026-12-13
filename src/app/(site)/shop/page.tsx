import Link from "next/link";
import { prisma } from "@/lib/db";
import { formatPrice } from "@/lib/format";

export const metadata = { title: "Shop" };

export default async function ShopPage() {
  const products = await prisma.merchProduct.findMany({
    where: { published: true, active: true, variants: { some: { available: true } } },
    include: { variants: { where: { available: true }, select: { priceCents: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <section className="wrap">
      <div className="section-head">
        <h2>Shop</h2>
        <span className="mono" style={{ color: "var(--graphite)" }}>Prints, stickers and shirts · Free shipping</span>
      </div>
      {products.length === 0 ? (
        <p className="mono" style={{ paddingBottom: 80 }}>New merch is on the way.</p>
      ) : (
        <div className="grid">
          {products.map((p) => {
            const prices = p.variants.map((v) => v.priceCents);
            const low = Math.min(...prices);
            const varies = prices.some((c) => c !== low);
            return (
              <Link key={p.id} href={`/shop/${p.slug}`} className="piece">
                <div className="frame">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.imageUrl} alt={p.name} loading="lazy" style={{ width: "100%", height: "auto", display: "block" }} />
                </div>
                <div className="label">
                  <span className="no">Merch</span>
                  <span className="price">{varies ? `From ${formatPrice(low)}` : formatPrice(low)}</span>
                  <span className="title">{p.name}</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
