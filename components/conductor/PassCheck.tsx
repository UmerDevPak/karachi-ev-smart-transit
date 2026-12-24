"use client";

import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BadgeCheck } from "lucide-react";
import { passCode } from "@/components/commuter/BoardingPass";
import { LINE_ORDER } from "@/lib/lines";
import { passNeedsCheckOn, verifyBoardingPass } from "@/lib/transitActions";
import type { BusTelemetry, RouteId, TicketRecord } from "@/types/transit";

const CHECK: Record<"regular" | "student" | "disabled", string> = {
  regular: "Regular fare",
  student: "Student, check student card",
  disabled: "Disability pass, check card",
};

/** Passes riders bought in the app that still need a stamp on this line. */
export default function PassCheck({
  bus,
  tickets,
  onSelectRoute,
}: {
  bus: BusTelemetry;
  tickets: TicketRecord[];
  onSelectRoute?: (routeId: RouteId) => void;
}) {
  const reduceMotion = useReducedMotion();
  const [stampingId, setStampingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const waiting = tickets.filter((t) => passNeedsCheckOn(t, bus.routeId));
  const otherRoutesWaiting = LINE_ORDER.filter((r) => r !== bus.routeId)
    .map((routeId) => ({
      routeId,
      count: tickets.filter((t) => passNeedsCheckOn(t, routeId)).length,
    }))
    .filter((item) => item.count > 0);

  const stamp = async (ticket: TicketRecord) => {
    setStampingId(ticket.id);
    setMessage(null);
    try {
      await verifyBoardingPass(ticket.id, bus);
      setMessage({
        ok: true,
        text: `Pass ${passCode(ticket.id)} stamped on ${bus.fleetNumber}.`,
      });
    } catch (err) {
      setMessage({
        ok: false,
        text: `Pass not stamped. ${err instanceof Error ? err.message : "Try again."}`,
      });
    } finally {
      setStampingId(null);
    }
  };

  return (
    <section
      aria-labelledby="passes"
      className="rounded-xl border border-line bg-panel p-4 sm:p-5"
    >
      <h2 id="passes" className="text-xl font-bold">
        Passes to check
      </h2>
      <p className="text-sm text-muted">
        Match the 4-character code on the rider&rsquo;s phone, then stamp it.
      </p>
      {message && (
        <p
          role="status"
          className={`mt-3 text-sm ${message.ok ? "text-ok" : "text-bad"}`}
        >
          {message.text}
        </p>
      )}
      {waiting.length === 0 ? (
        <div className="mt-4 space-y-2.5">
          <p className="text-sm text-muted">
            No passes waiting on {bus.routeId}.
          </p>
          {otherRoutesWaiting.length > 0 && onSelectRoute && (
            <div className="flex flex-wrap gap-2">
              {otherRoutesWaiting.map(({ routeId, count }) => (
                <button
                  key={routeId}
                  type="button"
                  onClick={() => onSelectRoute(routeId)}
                  className="min-h-[44px] rounded-lg border border-ev3/50 bg-ev3/10 px-3 py-1.5 text-xs font-bold text-ev3 transition hover:bg-ev3/20 active:scale-[0.97]"
                >
                  {count} {count === 1 ? "pass" : "passes"} waiting on {routeId}{" "}
                  — switch bus
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <ul className="mt-3 space-y-2.5">
          <AnimatePresence initial={false}>
            {waiting.map((t) => (
              <motion.li
                key={t.id}
                layout={!reduceMotion}
                initial={reduceMotion ? false : { opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ type: "spring", stiffness: 380, damping: 34 }}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-inset p-3"
              >
                <span className="font-mono text-2xl font-bold tracking-widest">
                  {passCode(t.id)}
                </span>
                <span className="min-w-[140px] flex-1 text-sm">
                  <span className="block font-semibold">
                    {CHECK[t.passengerCategory ?? "regular"]}, Rs. {t.farePkr}
                  </span>
                  <span className="block text-muted">
                    {t.status === "validated"
                      ? `Changing here, to ${t.destinationStopName}`
                      : `${t.originStopName} to ${t.transferStopName ?? t.destinationStopName}`}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={stampingId !== null}
                  onClick={() => void stamp(t)}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-lg bg-ok px-5 font-bold text-on-accent active:scale-[0.97] disabled:opacity-50 sm:w-auto"
                >
                  <BadgeCheck className="h-5 w-5" aria-hidden="true" />
                  {stampingId === t.id ? "Stamping…" : "Stamp pass"}
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}
