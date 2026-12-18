import { prisma } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { printfulConfigured } from "@/lib/printful";
import { printifyConfigured } from "@/lib/printify";
import { saveMerchDescription, toggleMerch, toggleMerchHomepage, toggleMerchWallArt } from "../../actions";
import { AutoConfirmForm, ConnectUpdates, SyncButton } from "./MerchTools";

export default async function MerchAdmin() {
  const [products, settings] = await Promise.all([
    prisma.merchProduct.findMany({ where: { active: true }, orderBy: { createdAt: "desc" }, include: { variants: true } }),
    getSettings(),
  ]);
  const configured = printfulConfigured();
  const printify = printifyConfigured();

  return (
    <>
      <h1>Merch</h1>
      <p style={{ maxWidth: "62ch", marginBottom: 20 }}>
        Make your stickers, shirts, prints and decks in Printful or Printify, give each one a retail price there, then press
        its <b>Sync</b> button. New products come in hidden. Click <b>Hidden</b> to put one in the shop.
        For a print, click <b>Merch</b> under Listed in to move it to the Wall Art page.
        When someone buys merch, each item goes to the shop that makes it, and that shop prints and ships it.
      </p>

      <h2 style={{ marginBottom: 12 }}>Printful</h2>
      {!configured && (
        <p className="notice error" style={{ marginBottom: 20 }}>
          Printful isn't connected yet. Add <code>PRINTFUL_API_TOKEN</code> in Vercel (Settings → Environment
          Variables) and redeploy. The README has step-by-step instructions.
        </p>
      )}
      <div style={{ display: "grid", gap: 24, marginBottom: 32 }}>
        <SyncButton shop="Printful" />
        <AutoConfirmForm shop="Printful" on={settings.printfulAutoConfirm} />
        <div style={{ display: "grid", gap: 8 }}>
          <p className="mono" style={{ color: "var(--graphite)" }}>
            One-time setup: lets Printful send tracking numbers here and re-sync when you change a product.
          </p>
          <ConnectUpdates shop="Printful" />
        </div>
      </div>

      <h2 style={{ marginBottom: 12 }}>Printify</h2>
      {!printify && (
        <p className="notice error" style={{ marginBottom: 20 }}>
          Printify isn't connected yet. Add <code>PRINTIFY_API_TOKEN</code> in Vercel (Settings → Environment
          Variables) and redeploy. The README has step-by-step instructions.
        </p>
      )}
      <div style={{ display: "grid", gap: 24, marginBottom: 32 }}>
        <SyncButton shop="Printify" />
        <AutoConfirmForm shop="Printify" on={settings.printifyAutoConfirm} />
        <div style={{ display: "grid", gap: 8 }}>
          <p className="mono" style={{ color: "var(--graphite)" }}>
            One-time setup: lets Printify send tracking numbers here, re-sync when you change a product, and finish
            publishing when you press Publish in Printify.
          </p>
          <ConnectUpdates shop="Printify" />
        </div>
      </div>

      {products.length === 0 ? (
        <p>No merch yet. Products appear here after you sync.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th></th><th>Product</th><th>Made by</th><th>Price</th><th>Options</th><th>In shop</th><th>Listed in</th><th>Homepage</th><th>Description</th></tr></thead>
            <tbody>
              {products.map((p) => {
                const live = p.variants.filter((v) => v.available);
                const prices = live.map((v) => v.priceCents);
                return (
                  <tr key={p.id}>
                    <td>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p.imageUrl && <img src={p.imageUrl} alt="" />}
                    </td>
                    <td>
                      {p.published ? <a href={`/shop/${p.slug}`} target="_blank" style={{ fontStyle: "italic" }}>{p.name}</a> : <span style={{ fontStyle: "italic" }}>{p.name}</span>}
                    </td>
                    <td><span className="pill muted">{p.provider === "printify" ? "Printify" : "Printful"}</span></td>
                    <td className="num">
                      {prices.length === 0 ? <span className="pill muted">No price</span> : Math.min(...prices) === Math.max(...prices) ? formatPrice(prices[0]) : `${formatPrice(Math.min(...prices))}–${formatPrice(Math.max(...prices))}`}
                    </td>
                    <td className="num">{live.length} of {p.variants.length}</td>
                    <td>
                      <form action={toggleMerch}>
                        <input type="hidden" name="id" value={p.id} />
                        <button className="linkish" title="Click to change">{p.published ? <span className="pill ok">Shown</span> : <span className="pill muted">Hidden</span>}</button>
                      </form>
                    </td>
                    <td>
                      <form action={toggleMerchWallArt}>
                        <input type="hidden" name="id" value={p.id} />
                        <button className="linkish" title="Click to change"><span className="pill">{p.wallArt ? "Wall Art" : "Merch"}</span></button>
                      </form>
                    </td>
                    <td>
                      {p.wallArt ? (
                        <span className="pill muted">Merch only</span>
                      ) : (
                        <form action={toggleMerchHomepage}>
                          <input type="hidden" name="id" value={p.id} />
                          <button className="linkish" title="Click to change">{p.onHomepage === false ? <span className="pill muted">Off</span> : <span className="pill ok">On</span>}</button>
                        </form>
                      )}
                    </td>
                    <td style={{ minWidth: 260 }}>
                      <form action={saveMerchDescription} style={{ display: "grid", gap: 6 }}>
                        <input type="hidden" name="id" value={p.id} />
                        <textarea name="description" defaultValue={p.description} rows={2} style={{ font: "inherit", fontSize: 14, padding: 8, border: "1px solid var(--rule)" }} />
                        <div><button className="btn ghost small">Save</button></div>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mono" style={{ color: "var(--graphite)", marginTop: 12 }}>
        Prices, sizes and photos come from Printful or Printify. Change them there, then sync again.
      </p>
    </>
  );
}
