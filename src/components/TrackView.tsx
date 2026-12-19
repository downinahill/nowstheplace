"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** Reports each public page view to /api/track for the dashboard's Traffic page. */
export function TrackView() {
  const pathname = usePathname();
  const first = useRef(true);

  useEffect(() => {
    // Only the first page of a visit has a real outside referrer.
    let referrer = "";
    if (first.current) {
      try {
        const r = document.referrer ? new URL(document.referrer) : null;
        if (r && r.host !== location.host) referrer = r.host;
      } catch {}
      first.current = false;
    }
    const body = JSON.stringify({ path: pathname, referrer });
    try {
      if (!navigator.sendBeacon?.("/api/track", new Blob([body], { type: "application/json" }))) {
        fetch("/api/track", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
      }
    } catch {}
  }, [pathname]);

  return null;
}
