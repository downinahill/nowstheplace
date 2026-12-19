import { prisma } from "@/lib/db";

export const metadata = { title: "Traffic" };

const TZ = "America/New_York";
const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ }); // YYYY-MM-DD
const dayLabel = (key: string) =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

const PAGE_NAMES: Record<string, string> = { "/": "Home", "/work": "Wall Art", "/shop": "Merch", "/cart": "Cart" };

function top(rows: { key: string }[], n = 10) {
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.key, (counts.get(r.key) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}

function Ranked({ title, rows, empty, label }: { title: string; rows: [string, number][]; empty: string; label?: (k: string) => string }) {
  return (
    <div style={{ marginBottom: 28 }}>
      <h2 style={{ fontSize: 18, margin: "0 0 10px" }}>{title}</h2>
      {rows.length === 0 ? (
        <p className="mono">{empty}</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <tbody>
              {rows.map(([k, n]) => (
                <tr key={k}>
                  <td>{label ? label(k) : k}</td>
                  <td className="num" style={{ textAlign: "right" }}>{n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default async function TrafficPage() {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const views = await prisma.pageView.findMany({
    where: { createdAt: { gte: since } },
    select: { createdAt: true, path: true, referrer: true, country: true, visitor: true },
    orderBy: { createdAt: "desc" },
    take: 100000,
  });

  const today = dayKey(new Date());
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const uniq = (rows: typeof views) => new Set(rows.map((v) => `${dayKey(v.createdAt)}|${v.visitor}`)).size;
  const todays = views.filter((v) => dayKey(v.createdAt) === today);
  const week = views.filter((v) => v.createdAt.getTime() >= weekAgo);

  // Last 14 days, newest first, including days with no visits.
  const days: { key: string; visitors: number; views: number }[] = [];
  for (let i = 0; i < 14; i++) {
    const key = dayKey(new Date(Date.now() - i * 24 * 60 * 60 * 1000));
    const rows = views.filter((v) => dayKey(v.createdAt) === key);
    days.push({ key, visitors: new Set(rows.map((v) => v.visitor)).size, views: rows.length });
  }
  const maxVisitors = Math.max(1, ...days.map((d) => d.visitors));

  const pages = top(views.map((v) => ({ key: v.path })));
  const sources = top(views.filter((v) => v.referrer).map((v) => ({ key: v.referrer })));
  const direct = views.filter((v) => !v.referrer).length;
  const countries = top(views.filter((v) => v.country).map((v) => ({ key: v.country })), 8);

  return (
    <>
      <h1>Traffic</h1>
      <div className="tiles">
        <div className="tile"><b>{uniq(todays)}</b><span>Visitors today</span></div>
        <div className="tile"><b>{uniq(week)}</b><span>Visitors, 7 days</span></div>
        <div className="tile"><b>{uniq(views)}</b><span>Visitors, 30 days</span></div>
        <div className="tile"><b>{views.length}</b><span>Page views, 30 days</span></div>
      </div>

      <h2 style={{ fontSize: 18, margin: "0 0 10px" }}>Last 14 days</h2>
      <div className="table-wrap" style={{ marginBottom: 28 }}>
        <table className="table">
          <thead><tr><th>Day</th><th>Visitors</th><th></th><th>Views</th></tr></thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.key}>
                <td style={{ whiteSpace: "nowrap" }}>{d.key === today ? "Today" : dayLabel(d.key)}</td>
                <td className="num">{d.visitors}</td>
                <td style={{ width: "50%" }}>
                  <div style={{ height: 10, width: `${(d.visitors / maxVisitors) * 100}%`, minWidth: d.visitors ? 3 : 0, background: "var(--ink)" }} />
                </td>
                <td className="num">{d.views}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Ranked title="Top pages (30 days)" rows={pages} empty="No visits yet." label={(k) => PAGE_NAMES[k] ?? k} />
      <Ranked
        title="Where visitors came from (30 days)"
        rows={sources}
        empty="No outside links yet."
      />
      {views.length > 0 && (
        <p className="mono" style={{ marginTop: -16, marginBottom: 28, color: "var(--graphite)" }}>
          Plus {direct} views with no source: typed in, bookmarks, or apps that hide where the visit came from.
        </p>
      )}
      <Ranked title="Countries (30 days)" rows={countries} empty="No data yet." />

      <p className="mono" style={{ color: "var(--graphite)" }}>
        Your own visits don't count while you're logged in here. Most bots are filtered out, and ad blockers usually don't block it.
      </p>
    </>
  );
}
