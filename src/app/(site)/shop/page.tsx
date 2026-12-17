import { getMerch } from "@/lib/merch";
import { MerchCard } from "@/components/MerchCard";

export const metadata = { title: "Shirts & Merch" };

export default async function ShopPage() {
  const products = await getMerch();

  return (
    <section className="wrap">
      <div className="section-head">
        <h2>Shirts &amp; Merch</h2>
        <span className="mono" style={{ color: "var(--graphite)" }}>Free shipping</span>
      </div>
      {products.length === 0 ? (
        <p className="mono" style={{ paddingBottom: 80 }}>New merch is on the way.</p>
      ) : (
        <div className="grid">
          {products.map((p) => (
            <MerchCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </section>
  );
}
