"use client";

import dynamic from "next/dynamic";
import { useLayoutEffect, useState } from "react";
import type { TransitMapProps } from "./TransitMapInner";

const TransitMapInner = dynamic(() => import("./TransitMapInner"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[360px] h-[56dvh] lg:h-[460px] w-full items-center justify-center rounded-xl border border-line bg-panel text-sm text-muted">
      <span>Loading the map…</span>
    </div>
  ),
});

export type { TransitMapProps };

/**
 * SSR-safe Leaflet map boundary (`next/dynamic` with `ssr: false`)
 * wrapped inside `relative z-0 isolate` so Leaflet panes (`z-index: 400-1000`)
 * never bleed over global overlays (`JudgeRoleSwitcher`, `CopilotDrawer`).
 */
export default function TransitMapClient(props: TransitMapProps) {
  // With `cacheComponents`, Next hides a page you leave instead of unmounting
  // it. Leaflet destroys its map at that point and cannot revive it, so drop
  // the map on hide and build a fresh one when the page is shown again.
  const [shown, setShown] = useState(false);
  useLayoutEffect(() => {
    // Intentional: this must run again each time the page is shown.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShown(true);
    return () => setShown(false);
  }, []);

  return (
    <div className="relative z-0 isolate w-full">
      {shown && <TransitMapInner {...props} />}
    </div>
  );
}
