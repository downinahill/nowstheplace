import Link from "next/link";
import type { Settings } from "@prisma/client";
import { formatPrice } from "@/lib/format";

type Info = Pick<Settings, "shippingCents" | "shippingDetails" | "returnsPolicy">;

/** What shipping costs. Follows the flat rate in Site settings, so it always matches checkout. */
export function shippingLine(s: Info, kind: "original" | "merch") {
  if (kind === "merch") return "Free within the US. Printed to order, then shipped straight from the print shop.";
  return s.shippingCents > 0 ? `${formatPrice(s.shippingCents)} flat rate per order, within the US.` : "Free within the US.";
}

export function BuyerInfo({ s, kind }: { s: Info; kind: "original" | "merch" }) {
  return (
    <>
      <dl className="info">
        <div>
          <dt>Shipping</dt>
          <dd>{shippingLine(s, kind)}{kind === "original" && s.shippingDetails ? ` ${s.shippingDetails}` : ""}</dd>
        </div>
        {s.returnsPolicy && <div><dt>Returns</dt><dd>{s.returnsPolicy}</dd></div>}
      </dl>
      <Link className="linkish" href="/shipping">Shipping &amp; returns</Link>
    </>
  );
}
