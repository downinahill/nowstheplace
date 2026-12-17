import Link from "next/link";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { getHomepageMerch } from "@/lib/merch";
import { MerchCard } from "@/components/MerchCard";
import { Piece } from "@/components/Piece";

export default async function Home() {
  const s = await getSettings();
  const [featured, total, available, merch] = await Promise.all([
    prisma.artwork.findMany({ where: { published: true, featured: true }, orderBy: { number: "desc" }, take: 6 }),
    prisma.artwork.count({ where: { published: true } }),
    prisma.artwork.count({ where: { published: true, status: "AVAILABLE" } }),
    getHomepageMerch(),
  ]);
  const works = featured.length
    ? featured
    : await prisma.artwork.findMany({ where: { published: true }, orderBy: { number: "desc" }, take: 6 });
  // Merch sits after the first three pieces, so phones reach it without scrolling past all six.
  const firstWorks = merch.length ? works.slice(0, 3) : works;
  const moreWorks = works.slice(firstWorks.length);

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <h1>
            {s.siteName}
            <span className="dot">.</span>
          </h1>
          <div className="hero-meta">
            <span>
              {s.tagline} by {s.artistName}
            </span>
            <span>
              {total} works · {available} available
            </span>
          </div>
          <nav className="hero-links" aria-label="Shop by type">
            <Link className="btn" href="/work">Wall Art</Link>
            <Link className="btn ghost" href="/shop">Shirts &amp; Merch</Link>
          </nav>
        </div>
      </section>
      <section className="wrap">
        <div className="section-head">
          <h2>On the wall</h2>
          <Link className="mono" href="/work">
            See all →
          </Link>
        </div>
        <div className="grid">
          {firstWorks.map((a, i) => (
            <Piece key={a.id} art={a} priority={i < 3} />
          ))}
        </div>
      </section>
      {merch.length > 0 && (
        <section className="merch-band">
          <div className="wrap">
            <div className="section-head">
              <h2>Shirts &amp; merch</h2>
              <Link className="mono" href="/shop">
                See all →
              </Link>
            </div>
            <div className="merch-row">
              {merch.map((p) => (
                <MerchCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        </section>
      )}
      {moreWorks.length > 0 && (
        <section className="wrap">
          <div className="section-head">
            <h2>More art</h2>
            <Link className="mono" href="/work">
              See all →
            </Link>
          </div>
          <div className="grid">
            {moreWorks.map((a) => (
              <Piece key={a.id} art={a} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
