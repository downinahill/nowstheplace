import { Analytics } from "@vercel/analytics/react";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { TrackView } from "@/components/TrackView";

// Tracking sits in the public site's layout only, so admin dashboard visits aren't counted.
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main>{children}</main>
      <SiteFooter />
      <Analytics />
      <TrackView />
    </>
  );
}
