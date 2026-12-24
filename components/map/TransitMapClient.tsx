"use client";

import dynamic from "next/dynamic";
import type { TransitMapProps } from "./TransitMapInner";

const TransitMapInner = dynamic(() => import("./TransitMapInner"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[460px] w-full items-center justify-center rounded-2xl border border-white/10 bg-slate-900 text-sm text-slate-400">
      Loading Karachi EV Transit Map...
    </div>
  ),
});

export type { TransitMapProps };

/**
 * SSR-safe Leaflet map boundary (`next/dynamic` with `ssr: false`).
 * Never import `leaflet` or `leaflet.css` outside client-only modules.
 */
export default function TransitMapClient(props: TransitMapProps) {
  return <TransitMapInner {...props} />;
}
