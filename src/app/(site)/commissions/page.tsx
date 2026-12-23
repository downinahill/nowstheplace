import Image from "next/image";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { CommissionForm } from "./CommissionForm";

export const metadata = { title: "Commissions" };
export const dynamic = "force-dynamic";

export default async function CommissionsPage() {
  const [s, examples] = await Promise.all([
    getSettings(),
    prisma.commissionExample.findMany({ orderBy: { createdAt: "desc" }, take: 12 }),
  ]);
  const past = examples.length > 0 && (
    <section style={{ marginBottom: 40 }}>
      <h2 className="sub">Past commissions</h2>
      <div className="examples">
        {examples.map((e) => (
          <figure key={e.id}>
            <Image src={e.imageUrl} alt={e.title} width={e.imageWidth} height={e.imageHeight} sizes="(max-width: 700px) 50vw, 300px" />
            <figcaption>
              <em>{e.title}</em>
              {e.note && <span>{e.note}</span>}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
  return (
    <section className="wrap page">
      <h1>Commissions</h1>
      {s.commissionsOpen ? (
        <>
          <p className="prose" style={{ marginBottom: 28 }}>
            Want something made just for you? Tell me what you have in mind and send a reference photo or two.
            I&apos;ll reply by email with a price and timeline before anything starts. Nothing is charged until we agree.
          </p>
          {(s.commissionPricing || s.commissionTurnaround) && (
            <dl className="info">
              {s.commissionPricing && <div><dt>Pricing</dt><dd>{s.commissionPricing}</dd></div>}
              {s.commissionTurnaround && <div><dt>Turnaround</dt><dd>{s.commissionTurnaround}</dd></div>}
            </dl>
          )}
          {past}
          {past && <h2 className="sub">Request yours</h2>}
          <CommissionForm />
        </>
      ) : (
        <>
          <p className="prose" style={{ marginBottom: 28 }}>
            I&apos;m booked up and not taking new commissions right now. Check back soon, or{" "}
            <Link href="/contact">send a note</Link> to ask about the waitlist.
          </p>
          {past}
        </>
      )}
    </section>
  );
}
