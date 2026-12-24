"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { BadgeCheck } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import LedBoard from "@/components/ui/LedBoard";
import type { PassengerCategory, TicketRecord } from "@/types/transit";

const CATEGORY_LABEL: Record<PassengerCategory, string> = {
  regular: "Regular rider",
  student: "Student, 50% off",
  disabled: "Disability pass, free travel",
};

/** Last characters of the ticket id, which the conductor sees in their list. */
export function passCode(ticketId: string): string {
  return ticketId.slice(-4).toUpperCase();
}

export default function BoardingPass({
  ticket,
  onDismiss,
}: {
  ticket: TicketRecord;
  onDismiss: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const firstChecked = ticket.status === "validated" || ticket.status === "synced";
  const finished = ticket.transferRouteId
    ? ticket.status === "synced"
    : firstChecked;

  const status = finished
    ? "Checked. Have a good trip."
    : firstChecked
      ? `First bus checked. Show this again on ${ticket.transferRouteId}.`
      : "Show this to the conductor when you board.";

  return (
    <motion.section
      aria-label="Your boarding pass"
      initial={reduceMotion ? false : { opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 26 }}
      className="overflow-hidden rounded-2xl border border-line bg-panel"
    >
      <div className="space-y-4 p-5">
        <div className="flex flex-wrap gap-2">
          <LedBoard routeId={ticket.routeId} />
          {ticket.transferRouteId && <LedBoard routeId={ticket.transferRouteId} />}
        </div>
        <div>
          <h2 className="text-2xl font-bold leading-tight">
            {ticket.originStopName} to {ticket.destinationStopName}
          </h2>
          {ticket.transferStopName && (
            <p className="mt-1 text-sm text-muted">
              Change to {ticket.transferRouteId} at {ticket.transferStopName}
            </p>
          )}
        </div>
        <div className="flex items-end justify-between gap-3">
          <p className="text-sm text-muted">
            {CATEGORY_LABEL[ticket.passengerCategory ?? "regular"]}
          </p>
          <p className="font-mono text-3xl font-bold tabular-nums">
            Rs. {ticket.farePkr}
          </p>
        </div>
      </div>

      <div className="relative" aria-hidden="true">
        <span className="absolute -left-3 -top-3 h-6 w-6 rounded-full border border-line bg-paper" />
        <span className="absolute -right-3 -top-3 h-6 w-6 rounded-full border border-line bg-paper" />
        <div className="mx-5 border-t-2 border-dashed border-line" />
      </div>

      <div className="flex flex-wrap items-center gap-5 p-5">
        <div className="relative shrink-0 rounded-lg bg-white p-2">
          <QRCodeSVG
            value={`KHI-PASS:${ticket.id}`}
            size={132}
            level="M"
            marginSize={2}
            title={`QR code for pass ${passCode(ticket.id)}`}
          />
          {firstChecked && (
            <motion.span
              key={ticket.status}
              initial={reduceMotion ? false : { scale: 2.2, opacity: 0, rotate: -30 }}
              animate={{ scale: 1, opacity: 1, rotate: -12 }}
              transition={{ type: "spring", stiffness: 420, damping: 22 }}
              className="absolute -bottom-3 -right-3 flex h-16 w-16 items-center justify-center rounded-full border-4 border-panel bg-ok text-on-accent"
            >
              <BadgeCheck className="h-9 w-9" aria-hidden="true" />
            </motion.span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-3xl font-bold tracking-widest">
            {passCode(ticket.id)}
          </p>
          <p
            aria-live="polite"
            className={`mt-1 text-sm ${firstChecked ? "text-ok" : "text-muted"}`}
          >
            {status}
          </p>
          <button
            type="button"
            onClick={onDismiss}
            className="mt-3 min-h-[44px] text-sm text-muted underline underline-offset-4 hover:text-ink"
          >
            Hide pass
          </button>
        </div>
      </div>
    </motion.section>
  );
}
