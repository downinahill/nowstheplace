import Link from "next/link";
import { shippingLine } from "@/components/BuyerInfo";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Shipping & returns" };
export const dynamic = "force-dynamic";

export default async function ShippingPage() {
  const s = await getSettings();
  return (
    <section className="wrap page">
      <h1>Shipping &amp; returns</h1>
      <dl className="info">
        <div><dt>Original art</dt><dd>{shippingLine(s, "original")}{s.shippingDetails ? ` ${s.shippingDetails}` : ""}</dd></div>
        <div><dt>Prints and merch</dt><dd>{shippingLine(s, "merch")}</dd></div>
        {s.returnsPolicy && <div><dt>Returns</dt><dd>{s.returnsPolicy}</dd></div>}
      </dl>
      <p className="prose">Questions about an order? <Link href="/contact">Send a note</Link>.</p>
    </section>
  );
}
