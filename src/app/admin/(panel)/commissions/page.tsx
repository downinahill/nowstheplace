import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { CommissionInfoForm, ExampleForm } from "./CommissionTools";
import { deleteCommission, deleteCommissionExample, setCommissionStatus, toggleCommissionsOpen } from "../../actions";

const STATUSES: [string, string][] = [
  ["new", "New"],
  ["talking", "Talking"],
  ["accepted", "Accepted"],
  ["declined", "Declined"],
  ["done", "Done"],
];

export default async function Commissions() {
  const [reqs, settings, examples] = await Promise.all([
    prisma.commissionRequest.findMany({ orderBy: { createdAt: "desc" } }),
    getSettings(),
    prisma.commissionExample.findMany({ orderBy: { createdAt: "desc" } }),
  ]);

  return (
    <>
      <h1>Commissions</h1>
      <form action={toggleCommissionsOpen} style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 24, flexWrap: "wrap" }}>
        <span>
          The Commissions page is{" "}
          {settings.commissionsOpen ? <span className="pill ok">Open</span> : <span className="pill sold">Closed</span>}
        </span>
        <button className="btn ghost small">{settings.commissionsOpen ? "Close commissions" : "Open commissions"}</button>
      </form>

      {reqs.length === 0 && <p>No requests yet. They show up here when someone fills in the form at /commissions.</p>}

      <div style={{ display: "grid", gap: 14, maxWidth: 820 }}>
        {reqs.map((r) => (
          <article key={r.id} className="tile" style={{ borderLeft: r.status === "new" ? "4px solid var(--dot)" : undefined }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <strong>
                {r.name} ·{" "}
                <a href={`mailto:${r.email}?subject=${encodeURIComponent(`Your commission request: ${r.subject}`)}`}>{r.email}</a>
              </strong>
              <span className="mono" style={{ color: "var(--graphite)" }}>{formatDate(r.createdAt)}</span>
            </div>
            <p style={{ fontStyle: "italic", margin: "8px 0" }}>{r.subject}</p>
            <p className="mono" style={{ margin: "6px 0", color: "var(--graphite)" }}>
              {[r.medium && `Medium: ${r.medium}`, r.size && `Size: ${r.size}`, r.budget && `Budget: ${r.budget}`, r.deadline && `By: ${r.deadline}`]
                .filter(Boolean)
                .join(" · ") || "No size, budget or date given"}
            </p>
            {r.details && <p style={{ whiteSpace: "pre-line", margin: "8px 0 12px" }}>{r.details}</p>}
            {r.photoUrls.length > 0 && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "8px 0 12px" }}>
                {r.photoUrls.map((u) => (
                  <a key={u} href={u} target="_blank">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={u} alt="Reference" style={{ width: 120, height: 120, objectFit: "cover", border: "1px solid var(--rule)" }} />
                  </a>
                ))}
              </div>
            )}
            <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
              <form action={setCommissionStatus} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input type="hidden" name="id" value={r.id} />
                <select name="status" defaultValue={r.status} style={{ font: "inherit", padding: 6 }}>
                  {STATUSES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                </select>
                <button className="linkish">Update</button>
              </form>
              <form action={deleteCommission}><input type="hidden" name="id" value={r.id} /><button className="linkish">Delete</button></form>
            </div>
          </article>
        ))}
      </div>

      <h2 style={{ fontSize: 24, margin: "48px 0 16px" }}>What buyers see</h2>
      <CommissionInfoForm pricing={settings.commissionPricing} turnaround={settings.commissionTurnaround} />

      <h2 style={{ fontSize: 24, margin: "48px 0 16px" }}>Past commissions</h2>
      <p>Finished work shown on the Commissions page, newest 12. Check that the buyer is OK with it being shown.</p>
      {examples.length > 0 && (
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 24 }}>
          {examples.map((e) => (
            <div key={e.id} style={{ width: 140 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={e.imageUrl} alt="" style={{ width: 140, height: 140, objectFit: "cover" }} />
              <div style={{ fontSize: 15 }}>{e.title}</div>
              <form action={deleteCommissionExample}><input type="hidden" name="id" value={e.id} /><button className="linkish">Remove</button></form>
            </div>
          ))}
        </div>
      )}
      <ExampleForm />
    </>
  );
}
