import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getPrints } from "@/lib/merch";
import { MerchCard } from "@/components/MerchCard";
import { Piece } from "@/components/Piece";

export const metadata = { title: "Wall Art" };

const FILTERS = [
  { key: "all", label: "All" },
  { key: "available", label: "Available" },
  { key: "sold", label: "Sold" },
  { key: "prints", label: "Prints" },
] as const;

export default async function WorkPage({ searchParams }: { searchParams: { show?: string } }) {
  const show = FILTERS.some((f) => f.key === searchParams.show) ? searchParams.show! : "all";
  const where: Prisma.ArtworkWhereInput = { published: true };
  if (show === "available") where.status = "AVAILABLE";
  if (show === "sold") where.status = "SOLD";
  const [works, prints] = await Promise.all([
    show === "prints" ? [] : prisma.artwork.findMany({ where, orderBy: { number: "desc" } }),
    show === "sold" ? [] : getPrints(),
  ]);

  const printPrices = prints.flatMap((p) => p.variants.map((v) => v.priceCents));
  const fromPrice = printPrices.length ? Math.min(...printPrices) : null;

  const filterNav = (
    <nav className="filters" aria-label="Filter works">
      {FILTERS.filter((f) => f.key !== "prints" || prints.length > 0 || show === "prints").map((f) => (
        <Link
          key={f.key}
          className="chip"
          href={f.key === "all" ? "/work" : `/work?show=${f.key}`}
          aria-current={show === f.key ? "page" : undefined}
        >
          {f.label}
        </Link>
      ))}
    </nav>
  );

  const printsGrid =
    prints.length > 0 ? (
      <div className="grid">
        {prints.map((p) => (
          <MerchCard key={p.id} product={p} />
        ))}
      </div>
    ) : (
      <p className="mono" style={{ paddingBottom: 80 }}>No prints yet.</p>
    );

  if (show === "prints") {
    return (
      <section className="wrap">
        <div className="section-head" id="prints">
          <h2>Prints</h2>
          {filterNav}
        </div>
        {printsGrid}
      </section>
    );
  }

  return (
    <section className="wrap">
      <div className="section-head">
        <h2>{prints.length ? "Originals" : "Wall Art"}</h2>
        {filterNav}
      </div>
      {prints.length > 0 && fromPrice !== null && (
        <p className="mono" style={{ margin: "-8px 0 20px" }}>
          <Link href="/work?show=prints">
            Prints available from ${(fromPrice / 100).toFixed(fromPrice % 100 ? 2 : 0)} →
          </Link>
        </p>
      )}
      {works.length === 0 ? (
        <p className="mono" style={{ paddingBottom: 80 }}>Nothing here yet.</p>
      ) : (
        <div className="grid">
          {works.map((a, i) => (
            <Piece key={a.id} art={a} priority={i < 3} />
          ))}
        </div>
      )}
      {prints.length > 0 && (
        <>
          <div className="section-head" id="prints">
            <h2>Prints</h2>
          </div>
          {printsGrid}
        </>
      )}
    </section>
  );
}
