"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, Calendar, Construction, Milestone } from "lucide-react";
import { KARACHI_BRT_CORRIDORS } from "@/lib/brtConstructionData";

const ACCENT_STYLES = {
  emerald: {
    border: "border-ok/30",
    bar: "bg-ok",
    badge: "bg-ok/10 text-ok border-ok/30",
    pctText: "text-ok",
  },
  rose: {
    border: "border-bad/30",
    bar: "bg-bad",
    badge: "bg-bad/10 text-bad border-bad/30",
    pctText: "text-bad",
  },
  amber: {
    border: "border-warn/30",
    bar: "bg-warn",
    badge: "bg-warn/10 text-warn border-warn/30",
    pctText: "text-warn",
  },
} as const;

export default function BrtConstructionTracker() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <section
      aria-label="Karachi BRT Construction Tracker (Dec 2026 Verified)"
      className="space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
            <Construction
              className="h-4 w-4 text-warn"
              aria-hidden="true"
            />
            Karachi BRT Construction Tracker
          </h2>
          <p className="text-xs text-muted">
            Verified Dec 2026 corridor progress, depot handovers &amp; live
            diversion advisories
          </p>
        </div>
        <span className="rounded-lg border border-line bg-paper px-2.5 py-1 font-mono text-[11px] font-semibold text-muted">
          DEC 2026 VERIFIED
        </span>
      </div>

      <div className="space-y-3">
        {KARACHI_BRT_CORRIDORS.map((corridor, idx) => {
          const style = ACCENT_STYLES[corridor.accentColor];
          return (
            <motion.article
              key={corridor.id}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.24,
                delay: shouldReduceMotion ? 0 : idx * 0.06,
                ease: [0.23, 1, 0.32, 1],
              }}
              className={`rounded-lg border bg-paper p-4 ${style.border}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-ink">
                      {corridor.name}
                    </h3>
                    <span
                      className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold ${style.badge}`}
                    >
                      {corridor.lengthKm} km
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted">
                    {corridor.corridor}
                  </p>
                </div>

                <div className="text-right">
                  <p
                    className={`tabular-nums font-mono text-lg font-extrabold ${style.pctText}`}
                  >
                    {corridor.completionPct}%
                  </p>
                  <p className="inline-flex items-center gap-1 text-[11px] text-muted">
                    <Calendar className="h-3 w-3" aria-hidden="true" />
                    {corridor.targetCompletion}
                  </p>
                </div>
              </div>

              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-inset">
                <motion.div
                  initial={shouldReduceMotion ? false : { width: 0 }}
                  animate={{ width: `${corridor.completionPct}%` }}
                  transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1] }}
                  className={`h-full rounded-full ${style.bar}`}
                />
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {corridor.subMilestones.map((m) => (
                  <div
                    key={m.label}
                    className="flex items-start gap-1.5 rounded-xl border border-line bg-panel px-2.5 py-2 text-[11px]"
                  >
                    <Milestone
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-semibold text-ink">{m.label}</p>
                      <p className="text-muted">{m.detail}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex items-start gap-2 rounded-xl border border-warn/25 bg-warn/10 px-3 py-2 text-[11px] text-warn">
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn"
                  aria-hidden="true"
                />
                <span>{corridor.trafficAlert}</span>
              </div>
            </motion.article>
          );
        })}
      </div>
    </section>
  );
}
