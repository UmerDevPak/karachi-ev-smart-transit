"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  Bell,
  BellRing,
  Bus,
  CheckCircle2,
  Clock,
  MapPin,
  Radar,
  ShieldCheck,
  Volume2,
} from "lucide-react";
import TransitMapClient from "@/components/map/TransitMapClient";
import { useBuses, useRoutes, useSharedTrip } from "@/hooks/useTransitData";
import { markTripPickedUp, updateGuardianReply } from "@/lib/transitActions";
import type { GuardianReply, SharedTripStatus } from "@/types/transit";

function playPickupChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };

    playTone(587.33, now, 0.22); // D5
    playTone(880.0, now + 0.2, 0.35); // A5
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore autoplay restrictions when AudioContext isn't unlocked yet.
  }
}

const GUARDIAN_CHIPS: readonly {
  reply: GuardianReply;
  label: string;
  activeClass: string;
}[] = [
  {
    reply: "on_my_way",
    label: "On My Way 🛵",
    activeClass: "border-cyan-400 bg-cyan-400 text-slate-950",
  },
  {
    reply: "waiting_at_stop",
    label: "Waiting at Stop Gate 📍",
    activeClass: "border-emerald-400 bg-emerald-400 text-slate-950",
  },
  {
    reply: "delayed_3m",
    label: "Running 3m Late ⏳",
    activeClass: "border-amber-400 bg-amber-400 text-slate-950",
  },
];

export default function TrackTripClient() {
  const params = useParams<{ tripId: string }>();
  const tripId = typeof params?.tripId === "string" ? params.tripId : null;
  const shouldReduceMotion = useReducedMotion();

  const { trip, loading, error } = useSharedTrip(tripId);
  const { data: buses } = useBuses();
  const { data: routes } = useRoutes();

  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);
  const [updatingReply, setUpdatingReply] = useState<GuardianReply | null>(
    null
  );
  const [confirmingPickup, setConfirmingPickup] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const prevStatusRef = useRef<SharedTripStatus | null>(null);

  const bus = useMemo(
    () => (trip ? buses.find((b) => b.id === trip.busId) ?? null : null),
    [buses, trip]
  );

  const route = useMemo(
    () => (trip ? routes.find((r) => r.id === trip.routeId) ?? null : null),
    [routes, trip]
  );

  const destStop = route?.stops[trip?.destinationStopIndex ?? 0] ?? null;

  const stopsAway = useMemo(() => {
    if (!trip || !bus || !route || route.stops.length === 0) return 2;
    if (trip.status === "arrived" || trip.status === "picked_up") return 0;
    const total = route.stops.length;
    const curr = bus.currentStopIndex % total;
    const dest = trip.destinationStopIndex % total;
    return dest >= curr ? dest - curr : total - curr + dest;
  }, [trip, bus, route]);

  const etaMins = useMemo(() => {
    if (trip?.status === "arrived" || trip?.status === "picked_up") return 0;
    const base = Math.max(1, stopsAway * 2);
    const delayAdd = bus?.delayMins ? Math.round(bus.delayMins / 2) : 0;
    return base + delayAdd;
  }, [trip?.status, stopsAway, bus?.delayMins]);

  const triggerAlerts = useCallback(
    (status: SharedTripStatus, passenger: string, stopName: string) => {
      playPickupChime();
      if (
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        try {
          new Notification("Safar-Guard Pickup Alert", {
            body:
              status === "arrived"
                ? `${passenger}'s EV bus has arrived at ${stopName}!`
                : `${passenger} is ~2 stops away from ${stopName}! Leave now for pickup.`,
          });
        } catch {
          // Ignore notification errors in restricted contexts.
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!trip) return;
    const prev = prevStatusRef.current;
    if (
      prev !== trip.status &&
      (trip.status === "approaching_pickup" || trip.status === "arrived")
    ) {
      triggerAlerts(trip.status, trip.passengerName, trip.destinationStop);
    }
    prevStatusRef.current = trip.status;
  }, [trip, triggerAlerts]);

  const handleEnableAudio = async () => {
    setAudioEnabled(true);
    playPickupChime();
    if (
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "default"
    ) {
      try {
        await Notification.requestPermission();
      } catch {
        // Ignore notification permission rejection.
      }
    }
    setToast("Audio alert chime unlocked & tested 🔔");
  };

  const handleGuardianChip = async (reply: GuardianReply) => {
    if (!trip) return;
    setUpdatingReply(reply);
    setToast(null);
    try {
      await updateGuardianReply(trip.id, reply);
      setToast(`Sent live status to ${trip.passengerName}: ${reply}`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Could not send status.");
    } finally {
      setUpdatingReply(null);
    }
  };

  const handleConfirmPickup = async () => {
    if (!trip) return;
    setConfirmingPickup(true);
    setToast(null);
    try {
      await markTripPickedUp(trip.id);
      setToast(`Safe pickup confirmed for ${trip.passengerName} ✅`);
    } catch (err) {
      setToast(
        err instanceof Error ? err.message : "Failed to confirm pickup."
      );
    } finally {
      setConfirmingPickup(false);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-4xl items-center justify-center px-6">
        <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-900 px-5 py-4 text-sm text-slate-300">
          <Radar className="h-5 w-5 animate-spin text-cyan-400" />
          <span>Connecting to Safar-Guard Live Pickup Radar...</span>
        </div>
      </main>
    );
  }

  if (error || !trip) {
    return (
      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-12">
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/40 p-6">
          <h1 className="text-lg font-bold text-white">
            Safar-Guard Trip Not Found
          </h1>
          <p className="mt-1 text-xs text-rose-200">
            {error ??
              `Trip ID "${tripId ?? ""}" was not found. Start a Live Guardian Alert from /app or /conductor.`}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-500/30 bg-slate-900/90 p-5">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
            <Radar className="h-3.5 w-3.5" aria-hidden="true" />
            Safar-Guard • Zero-Login Relative Pickup Portal
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">
            Tracking {trip.passengerName}
          </h1>
          <p className="text-xs text-slate-400">
            Guardian: <strong className="text-slate-200">{trip.guardianName}</strong>{" "}
            • Bus <span className="font-mono text-emerald-300">{trip.busId}</span>{" "}
            ({trip.routeId}) • Pickup:{" "}
            <strong className="text-cyan-300">{trip.destinationStop}</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={handleEnableAudio}
          className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition active:scale-[0.97] sm:w-auto ${
            audioEnabled
              ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
              : "border-amber-400/50 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25"
          }`}
        >
          {audioEnabled ? (
            <Volume2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          ) : (
            <Bell className="h-4 w-4 text-amber-300" aria-hidden="true" />
          )}
          <span>
            {audioEnabled ? "Audio Chime Armed 🔔" : "Enable Audio & Alerts 🔔"}
          </span>
        </button>
      </header>

      {/* 3-Stage Dynamic Alert Banner (+ Completed state) */}
      {trip.status === "aboard" && (
        <motion.section
          initial={shouldReduceMotion ? false : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-950/50 p-5"
        >
          <div className="flex items-start gap-3">
            <ShieldCheck
              className="mt-0.5 h-6 w-6 shrink-0 text-emerald-400"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-extrabold text-emerald-200">
                {trip.passengerName} safely boarded {trip.busId} at{" "}
                {trip.boardingStop} • ETA {etaMins} mins
              </p>
              <p className="mt-0.5 text-xs text-emerald-200/80">
                Currently {stopsAway} stops away from {trip.destinationStop}.
                Audio alert will ring automatically at &le;2 stops.
              </p>
            </div>
          </div>
          <span className="rounded-xl bg-emerald-400 px-3 py-1 font-mono text-xs font-extrabold text-slate-950">
            ABOARD
          </span>
        </motion.section>
      )}

      {trip.status === "approaching_pickup" && (
        <motion.section
          initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-amber-400 bg-amber-950/60 p-5 shadow-lg shadow-amber-950/50"
        >
          <div className="flex items-start gap-3">
            <BellRing
              className="mt-0.5 h-7 w-7 shrink-0 animate-bounce text-amber-300"
              aria-hidden="true"
            />
            <div>
              <p className="text-base font-black text-amber-200">
                PICKUP ALERT: {trip.passengerName} is{" "}
                {Math.max(1, stopsAway)} stops away from {trip.destinationStop}{" "}
                (~3-4 mins)! Leave now for pickup.
              </p>
              <p className="mt-1 text-xs text-amber-100/80">
                Tap &ldquo;On My Way&rdquo; or &ldquo;Waiting at Stop Gate&rdquo;
                below so {trip.passengerName} sees you immediately.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-3 py-1.5 font-mono text-xs font-black text-slate-950">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            AUDIO ALERT
          </span>
        </motion.section>
      )}

      {trip.status === "arrived" && (
        <motion.section
          initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-cyan-400 bg-cyan-950/60 p-5 shadow-lg shadow-cyan-950/50"
        >
          <div className="flex items-start gap-3">
            <MapPin
              className="mt-0.5 h-7 w-7 shrink-0 text-cyan-300"
              aria-hidden="true"
            />
            <div>
              <p className="text-base font-black text-cyan-100">
                {trip.busId} has arrived at {trip.destinationStop}!
              </p>
              <p className="mt-0.5 text-xs text-cyan-200/80">
                Meet {trip.passengerName} at the stop gate and tap Confirm Safe
                Pickup below.
              </p>
            </div>
          </div>
          <span className="rounded-xl bg-cyan-400 px-3 py-1.5 font-mono text-xs font-black text-slate-950">
            ARRIVED NOW
          </span>
        </motion.section>
      )}

      {trip.status === "picked_up" && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400 bg-emerald-950/60 p-5">
          <div className="flex items-center gap-3">
            <CheckCircle2
              className="h-6 w-6 text-emerald-400"
              aria-hidden="true"
            />
            <div>
              <p className="text-base font-bold text-emerald-100">
                Safe Pickup Confirmed for {trip.passengerName} at{" "}
                {trip.destinationStop}!
              </p>
              <p className="text-xs text-emerald-200/80">
                Safar-Guard live tracking session completed.
              </p>
            </div>
          </div>
          <span className="rounded-xl bg-emerald-400 px-3 py-1 font-mono text-xs font-extrabold text-slate-950">
            PICKED UP ✅
          </span>
        </section>
      )}

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-medium text-emerald-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <section className="lg:col-span-8">
          <TransitMapClient
            buses={bus ? [bus] : []}
            routes={route ? [route] : []}
            selectedBusId={bus?.id ?? null}
            pickupStopHighlight={
              destStop
                ? { lat: destStop.lat, lng: destStop.lng, name: destStop.name }
                : null
            }
            center={bus ? [bus.lat, bus.lng] : undefined}
            zoom={13}
            className="h-[52dvh] min-h-[340px] w-full overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-2xl lg:h-[420px]"
          />
        </section>

        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <Bus className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              Live Bus Telemetry
            </h2>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Bus / Route</span>
                <span className="font-mono font-bold text-white">
                  {trip.busId} ({trip.routeId})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Next Stop</span>
                <span className="font-semibold text-emerald-300">
                  {bus?.nextStopName ?? trip.destinationStop}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Stops to Pickup</span>
                <span className="tabular-nums font-mono font-bold text-white">
                  {stopsAway}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Estimated Arrival</span>
                <span className="inline-flex items-center gap-1 tabular-nums font-mono font-bold text-cyan-300">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {etaMins === 0 ? "At Stop" : `~${etaMins} mins`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Traffic Ahead</span>
                <span className="font-mono text-amber-300">
                  {bus?.trafficAhead ?? "clear"}
                  {(bus?.delayMins ?? 0) > 0 ? ` (+${bus?.delayMins}m)` : ""}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-4">
            <h2 className="text-sm font-bold text-white">
              1-Tap Relative Status Reply
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Syncs instantaneously to {trip.passengerName}&rsquo;s Commuter
              screen.
            </p>

            <div className="mt-3 flex flex-col gap-2">
              {GUARDIAN_CHIPS.map((chip) => {
                const isActive = trip.guardianReply === chip.reply;
                return (
                  <button
                    key={chip.reply}
                    type="button"
                    disabled={updatingReply !== null || trip.status === "picked_up"}
                    onClick={() => void handleGuardianChip(chip.reply)}
                    className={`min-h-[48px] w-full rounded-xl border py-3 text-xs font-extrabold transition active:scale-[0.97] disabled:opacity-50 ${
                      isActive
                        ? chip.activeClass
                        : "border-white/15 bg-slate-950 text-slate-200 hover:border-white/30"
                    }`}
                  >
                    {updatingReply === chip.reply ? "Sending..." : chip.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={confirmingPickup || trip.status === "picked_up"}
              onClick={handleConfirmPickup}
              className="mt-4 min-h-[48px] w-full rounded-xl bg-emerald-400 py-3 text-xs font-black text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-300 active:scale-[0.97] disabled:opacity-50"
            >
              {trip.status === "picked_up"
                ? "Safe Pickup Confirmed ✅"
                : confirmingPickup
                  ? "Confirming..."
                  : "Confirm Safe Pickup"}
            </button>
          </div>
        </aside>
      </div>
    </main>
  );
}
