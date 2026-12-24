"use client";

import React, { useEffect, useMemo, useState } from "react";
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

const GUARDIAN_REPLY_BADGE: Record<
  GuardianReply,
  { label: string; className: string }
> = {
  waiting_at_stop: {
    label: "Relative tapped: Waiting at Stop Gate 📍",
    className: "border-emerald-400/50 bg-emerald-500/20 text-emerald-200",
  },
  on_my_way: {
    label: "Relative tapped: On My Way 🛵",
    className: "border-cyan-400/50 bg-cyan-500/20 text-cyan-200",
  },
  delayed_3m: {
    label: "Relative tapped: Running 3m Late ⏳",
    className: "border-amber-400/50 bg-amber-500/20 text-amber-200",
  },
};

const STATUS_PILL: Record<
  SharedTripStatus,
  { label: string; className: string }
> = {
  aboard: {
    label: "ABOARD • TRACKING",
    className: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  },
  approaching_pickup: {
    label: "APPROACHING PICKUP ALERT",
    className: "border-amber-400/60 bg-amber-500/20 text-amber-200 animate-pulse",
  },
  arrived: {
    label: "ARRIVED AT PICKUP STOP",
    className: "border-cyan-400/60 bg-cyan-500/20 text-cyan-200",
  },
  picked_up: {
    label: "SAFE PICKUP CONFIRMED",
    className: "border-emerald-400/60 bg-emerald-500/25 text-emerald-200",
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
  const [activeTripId, setActiveTripId] = useState<string | null>(null);
  const [creating, setCreating] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(ACTIVE_TRIP_STORAGE_KEY);
      if (saved) setActiveTripId(saved);
    } catch {
      // Ignore storage access errors.
    }
  }, []);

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
      setActiveTripId(created.id);
      try {
        window.localStorage.setItem(ACTIVE_TRIP_STORAGE_KEY, created.id);
      } catch {
        // Ignore storage errors.
      }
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
      className="rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-slate-900/95 via-slate-900/90 to-cyan-950/35 p-5 shadow-xl"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
            <Radar className="h-3.5 w-3.5" aria-hidden="true" />
            Safar-Guard • Live Relative Pickup Radar
          </p>
          <h2 className="mt-0.5 text-base font-bold text-white">
            Notify Relative for Stop Pickup (Zero-Login Link)
          </h2>
          <p className="text-xs text-slate-400">
            Auto-alerts family when your EV bus is &le;2 stops away or arrives
            at your pickup stop.
          </p>
        </div>

        {trip && (
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[10px] font-bold ${
              STATUS_PILL[trip.status].className
            }`}
          >
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            {STATUS_PILL[trip.status].label}
          </span>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block text-[11px] text-slate-400">
          Select EV Bus
          <select
            value={selectedBus?.id ?? ""}
            onChange={(e) => handleBusChange(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-xl border border-white/10 bg-slate-950 px-2.5 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
          >
            {buses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.fleetNumber} ({b.routeId}) • Next: {b.nextStopName}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-[11px] text-slate-400">
          Passenger Name
          <input
            type="text"
            value={passengerName}
            onChange={(e) => setPassengerName(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-xl border border-white/10 bg-slate-950 px-2.5 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
          />
        </label>

        <label className="block text-[11px] text-slate-400">
          Relative / Guardian
          <input
            type="text"
            value={guardianName}
            onChange={(e) => setGuardianName(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-xl border border-white/10 bg-slate-950 px-2.5 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
          />
        </label>

        <label className="block text-[11px] text-slate-400">
          Pickup Stop ({selectedRoute?.code ?? "EV-1"})
          <select
            value={safeDestIdx}
            onChange={(e) => setDestStopIndex(Number(e.target.value))}
            className="mt-1 min-h-[44px] w-full rounded-xl border border-white/10 bg-slate-950 px-2.5 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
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
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:bg-cyan-300 active:scale-[0.97] disabled:opacity-50 sm:w-auto"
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
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-cyan-400/50 hover:text-white active:scale-[0.97] sm:flex-none"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copied ? "Link Copied!" : "Copy Link"}</span>
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 active:scale-[0.97] sm:flex-none"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Share via WhatsApp</span>
            </a>

            <Link
              href={trackPath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-400/15 px-3.5 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-400/25 active:scale-[0.97] sm:w-auto"
            >
              <span>Open Relative Pickup View (Judge Demo)</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </>
        )}
      </div>

      {errorMsg && (
        <p className="mt-3 text-xs text-rose-300">{errorMsg}</p>
      )}

      {trip && (
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2.5 text-xs"
        >
          <div className="text-slate-300">
            Tracking <strong className="text-white">{trip.passengerName}</strong>{" "}
            on <span className="font-mono text-cyan-300">{trip.busId}</span> →{" "}
            <strong className="text-white">{trip.destinationStop}</strong>{" "}
            <span className="font-mono text-[11px] text-slate-400">
              ({trip.id})
            </span>
          </div>

          {trip.status === "picked_up" ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-200">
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
            <span className="font-mono text-[11px] text-slate-400">
              Waiting for {trip.guardianName} status tap...
            </span>
          )}
        </motion.div>
      )}
    </section>
  );
}
