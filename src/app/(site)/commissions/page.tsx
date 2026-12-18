import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { CommissionForm } from "./CommissionForm";

export const metadata = { title: "Commissions" };
export const dynamic = "force-dynamic";

export default async function CommissionsPage() {
  const s = await getSettings();
  return (
    <section className="wrap page">
      <h1>Commissions</h1>
      {s.commissionsOpen ? (
        <>
          <p className="prose" style={{ marginBottom: 28 }}>
            Want something made just for you? Tell me what you have in mind and send a reference photo or two.
            I&apos;ll reply by email with a price and timeline before anything starts. Nothing is charged until we agree.
          </p>
          <CommissionForm />
        </>
      ) : (
        <p className="prose">
          I&apos;m booked up and not taking new commissions right now. Check back soon, or{" "}
          <Link href="/contact">send a note</Link> to ask about the waitlist.
        </p>
      )}
    </section>
  );
}
