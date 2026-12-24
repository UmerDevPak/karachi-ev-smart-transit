"use client";

import React, { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertOctagon,
  BatteryCharging,
  CheckCircle2,
  Compass,
  Gauge,
  Navigation,
  Sun,
  TrafficCone,
  Zap,
} from "lucide-react";
import { useBuses, useDepots } from "@/hooks/useTransitData";
import { findNearestActiveDepots } from "@/lib/haversine";
import { reserveChargerAndReroute, setBusTraffic } from "@/lib/transitActions";
import { BUS_WOMEN_SEATS_MAX, type TrafficLevel } from "@/types/transit";

const TRAFFIC_CONTROLS: readonly {
  level: TrafficLevel;
  label: string;
  activeStyle: string;
}[] = [
  {
    level: "clear",
    label: "Clear",
    activeStyle: "border-emerald-400 bg-emerald-400 text-slate-950",
  },
  {
    level: "moderate",
    label: "Moderate +5m",
    activeStyle: "border-amber-400 bg-amber-400 text-slate-950",
  },
  {
    level: "heavy_gridlock",
    label: "Heavy Gridlock +12m",
    activeStyle: "border-rose-500 bg-rose-500 text-white",
  },
];

export default function DriverCockpitPage() {
  const shouldReduceMotion = useReducedMotion();
  const { data: buses, loading: busesLoading } = useBuses();
  const { data: depots, loading: depotsLoading } = useDepots();

  const [selectedBusId, setSelectedBusId] = useState<string>("EV-1-01");
  const [reservingId, setReservingId] = useState<string | null>(null);
  const [updatingTraffic, setUpdatingTraffic] = useState<TrafficLevel | null>(
    null
  );
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const activeBus = useMemo(
    () => buses.find((b) => b.id === selectedBusId) ?? buses[0],
    [buses, selectedBusId]
  );

  const rankedDepots = useMemo(() => {
    if (!activeBus) return [];
    return findNearestActiveDepots(activeBus.lat, activeBus.lng, depots);
  }, [activeBus, depots]);

  const isLowBattery = (activeBus?.batteryPercent ?? 100) < 25;
  const offlineGridDepots = depots.filter((d) => d.powerSource === "Offline");

  const handleReserve = async (depotId: string, depotName: string) => {
    if (!activeBus) return;
    setReservingId(depotId);
    setFeedback(null);
    try {
      await reserveChargerAndReroute(activeBus.id, depotId);
      setFeedback({
        type: "ok",
        text: `Charger reserved at ${depotName}. ${activeBus.fleetNumber} status set to charging_needed.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text:
          err instanceof Error ? err.message : "Failed to reserve charger.",
      });
    } finally {
      setReservingId(null);
    }
  };

  const handleTrafficUpdate = async (level: TrafficLevel) => {
    if (!activeBus) return;
    setUpdatingTraffic(level);
    setFeedback(null);
    try {
      await setBusTraffic(activeBus.id, level);
      setFeedback({
        type: "ok",
        text: `Broadcasted traffic ahead for ${activeBus.fleetNumber}: ${level.replace("_", " ")}`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text:
          err instanceof Error
            ? err.message
            : "Failed to broadcast traffic update.",
      });
    } finally {
      setUpdatingTraffic(null);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-3.5 py-4 sm:gap-6 sm:px-6 sm:py-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-slate-900/80 p-4 sm:p-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-400 sm:text-xs">
            PEOPLES BUS EV • HIGH-CONTRAST DRIVER COCKPIT
          </p>
          <h1 className="mt-1 text-xl font-bold text-white sm:text-2xl">
            Telemetry, Traffic Broadcast &amp; Haversine Charger Routing
          </h1>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          {buses.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => {
                setSelectedBusId(b.id);
                setFeedback(null);
              }}
              className={`min-h-[48px] rounded-xl border px-3 py-2 font-mono text-xs font-bold transition active:scale-[0.97] ${
                activeBus?.id === b.id
                  ? "border-emerald-400 bg-emerald-400 text-slate-950"
                  : b.batteryPercent < 25
                    ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                    : "border-white/10 bg-slate-950 text-slate-300 hover:text-white"
              }`}
            >
              {b.fleetNumber} ({b.batteryPercent}%)
            </button>
          ))}
        </div>
      </header>

      {isLowBattery && activeBus && (
        <motion.section
          initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-rose-500 bg-rose-950/60 p-4 shadow-lg shadow-rose-950/50 sm:p-5"
        >
          <div className="flex items-start gap-3">
            <AlertOctagon
              className="mt-0.5 h-7 w-7 shrink-0 animate-pulse text-rose-400"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-sm font-extrabold text-rose-200 sm:text-base">
                CRITICAL LOW BATTERY (&lt;25%): {activeBus.fleetNumber} at{" "}
                <span className="tabular-nums">
                  {activeBus.batteryPercent}%
                </span>
              </h2>
              <p className="text-xs text-rose-200/80">
                Estimated range {activeBus.estimatedRangeKm} km.{" "}
                {offlineGridDepots.length > 0
                  ? `${offlineGridDepots.map((d) => d.name).join(", ")} is OFFLINE — Solar_Backup hubs prioritized below.`
                  : "Select the nearest active charging hub below to reserve a bay and reroute."}
              </p>
            </div>
          </div>
          <span className="rounded-xl bg-rose-500 px-3 py-1.5 font-mono text-xs font-bold text-white">
            {activeBus.activeStatus.toUpperCase()}
          </span>
        </motion.section>
      )}

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === "err"
              ? "border-rose-500/40 bg-rose-500/15 text-rose-200"
              : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
          }`}
        >
          <CheckCircle2
            className={`h-4 w-4 shrink-0 ${
              feedback.type === "err" ? "text-rose-400" : "text-emerald-400"
            }`}
            aria-hidden="true"
          />
          <span>{feedback.text}</span>
        </div>
      )}

      {busesLoading && buses.length === 0 ? (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-2xl border border-white/10 bg-slate-900"
            />
          ))}
        </section>
      ) : (
        activeBus && (
          <>
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-slate-900 p-5">
                <p className="flex items-center gap-1.5 text-xs text-slate-400">
                  <BatteryCharging
                    className="h-4 w-4 text-emerald-400"
                    aria-hidden="true"
                  />
                  State of Charge
                </p>
                <p
                  className={`mt-2 tabular-nums text-4xl font-black ${
                    isLowBattery ? "text-rose-400" : "text-emerald-400"
                  }`}
                >
                  {activeBus.batteryPercent}%
                </p>
                <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all ${
                      isLowBattery ? "bg-rose-500" : "bg-emerald-400"
                    }`}
                    style={{ width: `${activeBus.batteryPercent}%` }}
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900 p-5">
                <p className="flex items-center gap-1.5 text-xs text-slate-400">
                  <Compass
                    className="h-4 w-4 text-sky-400"
                    aria-hidden="true"
                  />
                  Estimated Range
                </p>
                <p className="mt-2 tabular-nums text-4xl font-black text-white">
                  {activeBus.estimatedRangeKm}{" "}
                  <span className="text-lg font-medium text-slate-400">km</span>
                </p>
                <p className="mt-2 font-mono text-xs text-slate-400">
                  Route {activeBus.routeId} • {activeBus.driverName}
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900 p-5">
                <p className="flex items-center gap-1.5 text-xs text-slate-400">
                  <Gauge
                    className="h-4 w-4 text-amber-400"
                    aria-hidden="true"
                  />
                  Speed &amp; Exact Load
                </p>
                <p className="mt-2 tabular-nums text-4xl font-black text-white">
                  {activeBus.speedKmh}{" "}
                  <span className="text-lg font-medium text-slate-400">
                    km/h
                  </span>
                </p>
                <p className="mt-2 tabular-nums text-xs text-slate-300">
                  {activeBus.passengerCount}/{activeBus.capacity} onboard •
                  Women:{" "}
                  <span className="text-pink-300">
                    {activeBus.womenSeatsAvailable ?? 0}/{BUS_WOMEN_SEATS_MAX}
                  </span>
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900 p-5">
                <p className="flex items-center gap-1.5 text-xs text-slate-400">
                  <Navigation
                    className="h-4 w-4 text-emerald-400"
                    aria-hidden="true"
                  />
                  Next Stop &amp; Delay
                </p>
                <p className="mt-2 text-xl font-bold text-white">
                  {activeBus.nextStopName}
                </p>
                <p className="mt-2 font-mono text-xs text-emerald-300">
                  ETA {activeBus.etaMinutes} min
                  {(activeBus.delayMins ?? 0) > 0
                    ? ` (+${activeBus.delayMins}m traffic)`
                    : " (On Time)"}
                </p>
              </div>
            </section>

            <section className="rounded-2xl border border-white/10 bg-slate-900/85 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                    <TrafficCone
                      className="h-4 w-4 text-amber-400"
                      aria-hidden="true"
                    />
                    1-Tap Traffic Ahead Broadcast ({activeBus.fleetNumber})
                  </h2>
                  <p className="text-xs text-slate-400">
                    Updates live map warning segments and Commuter ETAs across
                    Karachi in &lt;1.5s.
                  </p>
                </div>
                <span className="rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1 font-mono text-xs text-slate-200">
                  Current: {activeBus.trafficAhead ?? "clear"} (+
                  {activeBus.delayMins ?? 0}m)
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {TRAFFIC_CONTROLS.map((ctrl) => {
                  const isActive =
                    (activeBus.trafficAhead ?? "clear") === ctrl.level;
                  return (
                    <button
                      key={ctrl.level}
                      type="button"
                      disabled={updatingTraffic !== null}
                      onClick={() => void handleTrafficUpdate(ctrl.level)}
                      className={`min-h-[48px] rounded-xl border px-3 py-3 text-xs font-extrabold transition active:scale-[0.97] disabled:opacity-50 ${
                        isActive
                          ? ctrl.activeStyle
                          : "border-white/10 bg-slate-950 text-slate-300 hover:border-white/25"
                      }`}
                    >
                      {updatingTraffic === ctrl.level
                        ? "Updating..."
                        : ctrl.label}
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )
      )}

      <section className="rounded-2xl border border-white/10 bg-slate-900/85 p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white">
              Haversine Nearest Active Chargers
            </h2>
            <p className="text-xs text-slate-400">
              Filters out Offline / full depots and prioritizes Solar_Backup
              hubs during K-Electric outages.
            </p>
          </div>
          {activeBus?.assignedDepotId && (
            <span className="rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 font-mono text-xs text-emerald-300">
              Assigned: {activeBus.assignedDepotId}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {depotsLoading && depots.length === 0 ? (
            Array.from({ length: 2 }).map((_, i) => (
              <div
                key={i}
                className="h-36 animate-pulse rounded-2xl border border-white/10 bg-slate-950/70"
              />
            ))
          ) : (
            rankedDepots.map((item) => {
              const { depot, distanceKm, isSolarBackup, recommended, reason } =
                item;
              return (
                <div
                  key={depot.id}
                  className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 ${
                    recommended && isSolarBackup
                      ? "border-amber-400 bg-amber-500/10"
                      : recommended
                        ? "border-emerald-400 bg-emerald-500/10"
                        : "border-white/10 bg-slate-950/75"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-white">
                          {depot.name}
                        </h3>
                        {isSolarBackup ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                            <Sun className="h-3 w-3" aria-hidden="true" />
                            Solar_Backup
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                            <Zap className="h-3 w-3" aria-hidden="true" />
                            KE_Grid
                          </span>
                        )}
                        {recommended && (
                          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-950">
                            RECOMMENDED
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-300">{reason}</p>
                    </div>

                    <div className="shrink-0 text-right font-mono">
                      <p className="tabular-nums text-lg font-bold text-white">
                        {distanceKm} km
                      </p>
                      <p className="tabular-nums text-[11px] text-slate-400">
                        {depot.availableChargers}/{depot.totalChargers} chargers
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={
                      reservingId === depot.id ||
                      activeBus?.assignedDepotId === depot.id
                    }
                    onClick={() => handleReserve(depot.id, depot.name)}
                    className="min-h-[48px] w-full rounded-xl bg-emerald-400 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-300 active:scale-[0.98] disabled:opacity-50"
                  >
                    {activeBus?.assignedDepotId === depot.id
                      ? "Charger Reserved & Rerouting"
                      : reservingId === depot.id
                        ? "Reserving Bay..."
                        : "Reserve Charger & Reroute"}
                  </button>
                </div>
              );
            })
          )}

          {!depotsLoading && rankedDepots.length === 0 && (
            <p className="text-xs text-rose-300">
              No active charging depots currently available. Restore a depot in
              /depot Simulator.
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
