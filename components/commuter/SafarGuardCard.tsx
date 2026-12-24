"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  Radar,
  ShieldCheck,
} from "lucide-react";
import { useSharedTrip } from "@/hooks/useTransitData";
import { startSharedTrip } from "@/lib/transitActions";
import type {
  BusTelemetry,
  GuardianReply,
  SharedTripStatus,
  TransitRoute,
} from "@/types/transit";

const ACTIVE_TRIP_STORAGE_KEY = "codestorm_active_safar_trip";
const ACTIVE_TRIP_EVENT = "codestorm-safar-trip-change";

function subscribeActiveTrip(onChange: () => void): () => void {
  window.addEventListener(ACTIVE_TRIP_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(ACTIVE_TRIP_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readActiveTrip(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_TRIP_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveActiveTrip(id: string | null): void {
  try {
    if (id) window.localStorage.setItem(ACTIVE_TRIP_STORAGE_KEY, id);
    else window.localStorage.removeItem(ACTIVE_TRIP_STORAGE_KEY);
    window.dispatchEvent(new Event(ACTIVE_TRIP_EVENT));
  } catch {
    // Ignore storage access errors.
  }
}

const GUARDIAN_REPLY_BADGE: Record<
  GuardianReply,
  { label: string; className: string }
> = {
  waiting_at_stop: {
    label: "Relative tapped: Waiting at Stop Gate 📍",
    className: "border-ok/50 bg-ok/15 text-ok",
  },
  on_my_way: {
    label: "Relative tapped: On My Way 🛵",
    className: "border-ev3/50 bg-ev3/15 text-ev3",
  },
  delayed_3m: {
    label: "Relative tapped: Running 3m Late ⏳",
    className: "border-warn/50 bg-warn/15 text-warn",
  },
};

const STATUS_PILL: Record<
  SharedTripStatus,
  { label: string; className: string }
> = {
  aboard: {
    label: "ABOARD • TRACKING",
    className: "border-ok/40 bg-ok/10 text-ok",
  },
  approaching_pickup: {
    label: "APPROACHING PICKUP ALERT",
    className: "border-warn/60 bg-warn/15 text-warn animate-pulse",
  },
  arrived: {
    label: "ARRIVED AT PICKUP STOP",
    className: "border-ev3/60 bg-ev3/15 text-ev3",
  },
  picked_up: {
    label: "SAFE PICKUP CONFIRMED",
    className: "border-ok/60 bg-ok/15 text-ok",
  },
};

interface SafarGuardCardProps {
  buses: BusTelemetry[];
  routes: TransitRoute[];
}

export default function SafarGuardCard({ buses, routes }: SafarGuardCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const [selectedBusId, setSelectedBusId] = useState<string>("EV-1-01");
  const [passengerName, setPassengerName] = useState<string>(
    "Ayesha / Student Pass"
  );
  const [guardianName, setGuardianName] = useState<string>("Tariq (Father)");
  const [destStopIndex, setDestStopIndex] = useState<number>(7);
  const activeTripId = useSyncExternalStore(
    subscribeActiveTrip,
    readActiveTrip,
    () => null
  );
  const [creating, setCreating] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { trip } = useSharedTrip(activeTripId);

  const selectedBus = useMemo(
    () => buses.find((b) => b.id === selectedBusId) ?? buses[0],
    [buses, selectedBusId]
  );

  const selectedRoute = useMemo(
    () => routes.find((r) => r.id === selectedBus?.routeId) ?? routes[0],
    [routes, selectedBus]
  );

  const stops = selectedRoute?.stops ?? [];
  const safeDestIdx = Math.min(
    Math.max(0, destStopIndex),
    Math.max(0, stops.length - 1)
  );

  const handleBusChange = (busId: string) => {
    setSelectedBusId(busId);
    const bus = buses.find((b) => b.id === busId);
    const route = routes.find((r) => r.id === bus?.routeId);
    if (route && route.stops.length > 0) {
      const defaultIdx = Math.min(
        route.stops.length - 1,
        (bus?.currentStopIndex ?? 0) + 2
      );
      setDestStopIndex(defaultIdx);
    }
  };

  const handleStartAlert = async () => {
    if (!selectedBus || !selectedRoute) return;
    setCreating(true);
    setErrorMsg(null);
    try {
      const created = await startSharedTrip({
        bus: selectedBus,
        route: selectedRoute,
        passengerName,
        guardianName,
        destinationStopIndex: safeDestIdx,
      });
      saveActiveTrip(created.id);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not start Safar-Guard trip."
      );
    } finally {
      setCreating(false);
    }
  };

  const trackPath = trip ? `/track/${trip.id}` : "";
  const fullTrackUrl =
    typeof window !== "undefined" && trackPath
      ? `${window.location.origin}${trackPath}`
      : trackPath;

  const whatsappUrl = trip
    ? `https://wa.me/?text=${encodeURIComponent(
        `Safar-Guard Live Pickup Radar: ${trip.passengerName} boarded ${trip.busId} (${trip.routeId}) heading to ${trip.destinationStop}. Track live bus & pickup alert here: ${fullTrackUrl}`
      )}`
    : "#";

  const handleCopy = async () => {
    if (!fullTrackUrl) return;
    try {
      await navigator.clipboard.writeText(fullTrackUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors.
    }
  };

  return (
    <section
      aria-label="Safar-Guard: Notify Relative for Pickup"
      className="rounded-lg border border-ev3/30 bg-panel p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-ink">
            Tell family to pick you up
          </h2>
          <p className="text-xs text-muted">
            Send a link. They see your bus and get an alert when it is 2 stops away.
          </p>
        </div>

        {trip && (
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[11px] font-bold ${
              STATUS_PILL[trip.status].className
            }`}
          >
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            {STATUS_PILL[trip.status].label}
          </span>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block text-[11px] text-muted">
          Select EV Bus
          <select
            value={selectedBus?.id ?? ""}
            onChange={(e) => handleBusChange(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-2.5 py-2 text-xs text-ink focus:border-ev3 focus:outline-none"
          >
            {buses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.fleetNumber} ({b.routeId}) • Next: {b.nextStopName}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-[11px] text-muted">
          Passenger Name
          <input
            type="text"
            value={passengerName}
            onChange={(e) => setPassengerName(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-2.5 py-2 text-xs text-ink focus:border-ev3 focus:outline-none"
          />
        </label>

        <label className="block text-[11px] text-muted">
          Relative / Guardian
          <input
            type="text"
            value={guardianName}
            onChange={(e) => setGuardianName(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-2.5 py-2 text-xs text-ink focus:border-ev3 focus:outline-none"
          />
        </label>

        <label className="block text-[11px] text-muted">
          Pickup Stop ({selectedRoute?.code ?? "EV-1"})
          <select
            value={safeDestIdx}
            onChange={(e) => setDestStopIndex(Number(e.target.value))}
            className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-2.5 py-2 text-xs text-ink focus:border-ev3 focus:outline-none"
          >
            {stops.map((s, idx) => (
              <option key={s.id} value={idx}>
                #{idx + 1} {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleStartAlert}
          disabled={creating || !selectedBus || !selectedRoute}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-ev3 px-4 py-2.5 text-xs font-extrabold text-on-accent shadow-lg  transition hover:bg-ev3 active:scale-[0.97] disabled:opacity-50 sm:w-auto"
        >
          <Radar className="h-4 w-4" aria-hidden="true" />
          <span>
            {creating
              ? "Activating Radar..."
              : trip
                ? "Restart Guardian Alert"
                : "Start Live Guardian Alert"}
          </span>
        </button>

        {trip && (
          <>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-line bg-paper px-3 py-2 text-xs font-semibold text-ink transition hover:border-ev3/50 hover:text-ink active:scale-[0.97] sm:flex-none"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-ok" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copied ? "Link Copied!" : "Copy Link"}</span>
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-ok/40 bg-ok/10 px-3 py-2 text-xs font-semibold text-ok transition hover:bg-ok/15 active:scale-[0.97] sm:flex-none"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Share via WhatsApp</span>
            </a>

            <Link
              href={trackPath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-warn/50 bg-warn/10 px-3.5 py-2 text-xs font-bold text-warn transition hover:bg-warn/15 active:scale-[0.97] sm:w-auto"
            >
              <span>Open Relative Pickup View (Judge Demo)</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </>
        )}
      </div>

      {errorMsg && (
        <p className="mt-3 text-xs text-bad">{errorMsg}</p>
      )}

      {trip && (
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper px-3.5 py-2.5 text-xs"
        >
          <div className="text-muted">
            Tracking <strong className="text-ink">{trip.passengerName}</strong>{" "}
            on <span className="font-mono text-ev3">{trip.busId}</span> →{" "}
            <strong className="text-ink">{trip.destinationStop}</strong>{" "}
            <span className="font-mono text-[11px] text-muted">
              ({trip.id})
            </span>
          </div>

          {trip.status === "picked_up" ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-ok/50 bg-ok/15 px-2.5 py-1 text-[11px] font-bold text-ok">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Safe Pickup Confirmed ✅
            </span>
          ) : trip.guardianReply ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                GUARDIAN_REPLY_BADGE[trip.guardianReply].className
              }`}
            >
              {GUARDIAN_REPLY_BADGE[trip.guardianReply].label}
            </span>
          ) : (
            <span className="font-mono text-[11px] text-muted">
              Waiting for {trip.guardianName} status tap...
            </span>
          )}
        </motion.div>
      )}
    </section>
  );
}
