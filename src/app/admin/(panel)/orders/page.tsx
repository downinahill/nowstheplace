import { prisma } from "@/lib/db";
import { formatDate, formatPrice } from "@/lib/format";
import type { ShippingDetails as Ship, Tracking } from "@/lib/printful";
import { refreshPrintful, refreshPrintify, retryPrintful, retryPrintify, toggleShipped } from "../../actions";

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

function PrintfulCell({ o }: { o: { id: string; printfulOrderId: bigint | null; printfulStatus: string | null; printfulError: string | null; tracking: unknown } }) {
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

const PFY_LABEL: Record<string, string> = {
  submitting: "Sending… · check Printify if stuck",
  "not-sent": "Not sent",
  "on-hold": "On hold · approve in Printify",
  pending: "Sent to Printify",
  "sending-to-production": "Sending to production",
  "in-production": "Being made",
  "partially-fulfilled": "Partly shipped",
  fulfilled: "Shipped",
  canceled: "Canceled",
  "has-issues": "Has issues · check Printify",
  "had-issues": "Had issues · check Printify",
  "payment-not-received": "Payment not received · check Printify billing",
};

function PrintifyCell({ o }: { o: { id: string; printifyOrderId: string | null; printifyStatus: string | null; printifyError: string | null; printifyTracking: unknown } }) {
  const tracking = (Array.isArray(o.printifyTracking) ? o.printifyTracking : []) as Tracking;
  const st = o.printifyStatus;
  const bad = st === "canceled" || st === "not-sent" || st === "payment-not-received" || (st ?? "").includes("issues");
  const canSend = !o.printifyOrderId && (st == null || st === "not-sent" || st === "submitting");
  return (
    <div style={{ display: "grid", gap: 6, fontSize: 14 }}>
      {st && <span className={`pill ${st === "fulfilled" ? "ok" : bad ? "sold" : "muted"}`}>{PFY_LABEL[st] ?? st}</span>}
      {o.printifyError && <span style={{ color: "var(--dot)" }}>{o.printifyError}</span>}
      {tracking.map((t, i) => (
        <span key={i}>{t.url ? <a href={t.url} target="_blank">Track {t.carrier ?? "package"}</a> : `${t.carrier ?? ""} ${t.number ?? ""}`}</span>
      ))}
      <div style={{ display: "flex", gap: 10 }}>
        {canSend || (o.printifyOrderId && o.printifyError) ? (
          <form action={retryPrintify}><input type="hidden" name="id" value={o.id} /><button className="linkish">{o.printifyOrderId ? "Send to production" : "Send to Printify"}</button></form>
        ) : null}
        {o.printifyOrderId ? (
          <form action={refreshPrintify}><input type="hidden" name="id" value={o.id} /><button className="linkish">Refresh</button></form>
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
            <thead><tr><th>Date</th><th>Pieces</th><th>Buyer</th><th>Ship to</th><th>Total</th><th>Shipped</th><th>Print shop</th></tr></thead>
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
                    <td>
                      {o.items.some((i) => i.printfulVariantId != null) && (
                        <div style={{ marginBottom: 8 }}><b style={{ fontSize: 13 }}>Printful</b><PrintfulCell o={o} /></div>
                      )}
                      {o.items.some((i) => i.printifyVariantId != null) && (
                        <div><b style={{ fontSize: 13 }}>Printify</b><PrintifyCell o={o} /></div>
                      )}
                      {!o.items.some((i) => i.printfulVariantId != null || i.printifyVariantId != null) && <span style={{ color: "var(--graphite)" }}>—</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mono" style={{ color: "var(--graphite)", marginTop: 12 }}>Refunds are done in your Stripe dashboard. Merch is printed and shipped by Printful or Printify; “Shipped” flips on its own once every part of a merch-only order has shipped.</p>
    </>
  );
}
