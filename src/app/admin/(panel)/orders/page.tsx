import { prisma } from "@/lib/db";
import { formatDate, formatPrice } from "@/lib/format";
import type { ShippingDetails as Ship, Tracking } from "@/lib/printful";
import { refreshPrintful, retryPrintful, toggleShipped } from "../../actions";

const PF_LABEL: Record<string, string> = {
  draft: "Draft · confirm in Printful",
  pending: "Sent to Printful",
  inprocess: "Being made",
  onhold: "On hold · check Printful",
  partial: "Partly shipped",
  fulfilled: "Shipped",
  failed: "Failed",
  canceled: "Canceled",
  archived: "Archived",
};

function PrintfulCell({ o }: { o: { id: string; printfulOrderId: number | null; printfulStatus: string | null; printfulError: string | null; tracking: unknown } }) {
  const tracking = (Array.isArray(o.tracking) ? o.tracking : []) as Tracking;
  const bad = o.printfulStatus === "failed" || o.printfulStatus === "onhold" || o.printfulStatus === "canceled";
  return (
    <div style={{ display: "grid", gap: 6, fontSize: 14 }}>
      {o.printfulStatus && (
        <span className={`pill ${o.printfulStatus === "fulfilled" ? "ok" : bad ? "sold" : "muted"}`}>{PF_LABEL[o.printfulStatus] ?? o.printfulStatus}</span>
      )}
      {o.printfulError && <span style={{ color: "var(--dot)" }}>{o.printfulError}</span>}
      {tracking.map((t, i) => (
        <span key={i}>{t.url ? <a href={t.url} target="_blank">Track {t.carrier ?? "package"}</a> : `${t.carrier ?? ""} ${t.number ?? ""}`}</span>
      ))}
      <div style={{ display: "flex", gap: 10 }}>
        {!o.printfulOrderId || o.printfulStatus === "failed" || (o.printfulError && o.printfulStatus === "draft") ? (
          <form action={retryPrintful}><input type="hidden" name="id" value={o.id} /><button className="linkish">Send to Printful</button></form>
        ) : null}
        {o.printfulOrderId ? (
          <form action={refreshPrintful}><input type="hidden" name="id" value={o.id} /><button className="linkish">Refresh</button></form>
        ) : null}
      </div>
    </div>
  );
}

export default async function Orders() {
  const orders = await prisma.order.findMany({ where: { status: "PAID" }, orderBy: { createdAt: "desc" }, include: { items: true } });
  return (
    <>
      <h1>Orders</h1>
      {orders.length === 0 ? (
        <p>No orders yet. Paid orders show up here with the shipping address.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Date</th><th>Pieces</th><th>Buyer</th><th>Ship to</th><th>Total</th><th>Shipped</th><th>Printful</th></tr></thead>
            <tbody>
              {orders.map((o) => {
                const s = (o.shipping ?? {}) as Ship;
                const a = s.address ?? {};
                return (
                  <tr key={o.id}>
                    <td>{formatDate(o.createdAt)}</td>
                    <td>{o.items.map((i) => <div key={i.id} style={{ fontStyle: "italic" }}>{i.quantity > 1 ? `${i.quantity} × ` : ""}{i.title}</div>)}</td>
                    <td>{o.name}<br /><a href={`mailto:${o.email}`}>{o.email}</a></td>
                    <td style={{ fontSize: 14 }}>
                      {s.name}<br />{a.line1}{a.line2 ? `, ${a.line2}` : ""}<br />{a.city}, {a.state} {a.postal_code}
                    </td>
                    <td className="num">{formatPrice(o.amountCents)}</td>
                    <td>
                      <form action={toggleShipped}>
                        <input type="hidden" name="id" value={o.id} />
                        <button className="linkish">{o.shipped ? <span className="pill ok">Shipped</span> : <span className="pill sold">To ship</span>}</button>
                      </form>
                    </td>
                    <td>{o.items.some((i) => i.printfulVariantId != null) ? <PrintfulCell o={o} /> : <span style={{ color: "var(--graphite)" }}>—</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mono" style={{ color: "var(--graphite)", marginTop: 12 }}>Refunds are done in your Stripe dashboard. Merch is printed and shipped by Printful; “Shipped” flips on its own when Printful ships a merch-only order.</p>
    </>
  );
}
