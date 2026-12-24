"use client";

import dynamic from "next/dynamic";
import type { TransitMapProps } from "./TransitMapInner";

const TransitMapInner = dynamic(() => import("./TransitMapInner"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[360px] h-[56dvh] lg:h-[460px] w-full items-center justify-center rounded-xl border border-line bg-panel text-sm text-muted">
      <div className="flex items-center gap-2.5 animate-pulse">
        <span>Loading the map…</span>
      </div>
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
  return (
    <div className="relative z-0 isolate w-full">
      <TransitMapInner {...props} />
    </div>
  );
}
