import React, { Suspense } from "react";
import TrackTripClient from "@/components/track/TrackTripClient";

export default function TrackTripPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-[60vh] max-w-4xl items-center justify-center px-6">
          <div className="rounded-2xl border border-white/10 bg-slate-900 px-5 py-4 text-sm text-slate-300">
            Connecting to Safar-Guard Live Pickup Radar...
          </div>
        </main>
      }
    >
      <TrackTripClient />
    </Suspense>
  );
}
