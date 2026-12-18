"use client";

import { useAction } from "@/components/useAction";
import {
  connectPrintfulUpdates,
  connectPrintifyUpdates,
  savePrintfulSettings,
  savePrintifySettings,
  syncMerch,
  syncPrintify,
} from "../../actions";

type Shop = "Printful" | "Printify";

function Result({ r }: { r: { ok?: string; error?: string } | null }) {
  if (r?.error) return <p className="notice error">{r.error}</p>;
  if (r?.ok) return <p className="notice">{r.ok}</p>;
  return null;
}

export function SyncButton({ shop = "Printful" }: { shop?: Shop }) {
  const { pending, result, onSubmit } = useAction(shop === "Printify" ? syncPrintify : syncMerch);
  return (
    <form onSubmit={onSubmit} style={{ display: "grid", gap: 12 }}>
      <div><button className="btn" disabled={pending}>{pending ? "Syncing… (can take a minute)" : `Sync from ${shop}`}</button></div>
      <Result r={result} />
    </form>
  );
}

export function ConnectUpdates({ shop = "Printful" }: { shop?: Shop }) {
  const { pending, result, onSubmit } = useAction(shop === "Printify" ? connectPrintifyUpdates : connectPrintfulUpdates);
  return (
    <form onSubmit={onSubmit} style={{ display: "grid", gap: 12 }}>
      <div><button className="btn ghost small" disabled={pending}>{pending ? "Connecting…" : "Connect shipping updates"}</button></div>
      <Result r={result} />
    </form>
  );
}

export function AutoConfirmForm({ on, shop = "Printful" }: { on: boolean; shop?: Shop }) {
  const { pending, result, onSubmit } = useAction(shop === "Printify" ? savePrintifySettings : savePrintfulSettings);
  return (
    <form onSubmit={onSubmit} style={{ display: "grid", gap: 12 }}>
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 16 }}>
        <input type="checkbox" name="autoConfirm" defaultChecked={on} style={{ marginTop: 5 }} />
        <span>
          <b>Send paid {shop} orders straight to production.</b>{" "}
          {shop === "Printify"
            ? "When this is off, paid orders wait in Printify as “On hold”. Set Printify's order approval to Manual (store settings) if you want them to wait until you approve them there."
            : "When this is off, paid merch orders wait in Printful as drafts, and nothing is printed or charged to your Printful card until you click Confirm there."}
        </span>
      </label>
      <div><button className="btn ghost small" disabled={pending}>{pending ? "Saving…" : "Save"}</button></div>
      <Result r={result} />
    </form>
  );
}
