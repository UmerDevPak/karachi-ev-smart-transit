"use client";

import React, { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  Battery,
  Bus,
  CreditCard,
  MapPin,
  QrCode,
  RefreshCw,
  Users,
  Zap,
} from "lucide-react";
import CopilotDrawer from "@/components/chat/CopilotDrawer";
import TransitMapClient from "@/components/map/TransitMapClient";
import { useAuth } from "@/context/AuthContext";
import { useBuses, useDepots, useRoutes } from "@/hooks/useTransitData";
import { calculateSmtaFarePkr } from "@/lib/haversine";
import type { CrowdStatus, RouteId } from "@/types/transit";

const CROWD_BADGE: Record<
  CrowdStatus,
  { label: string; className: string }
> = {
  seats_available: {
    label: "Seats Available",
    className: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
  },
  standing: {
    label: "Standing Only",
    className: "border-amber-500/30 bg-amber-500/15 text-amber-300",
  },
  full: {
    label: "Bus Full",
    className: "border-rose-500/30 bg-rose-500/15 text-rose-300",
  },
};

export default function CommuterAppPage() {
  const shouldReduceMotion = useReducedMotion();
  const { profile } = useAuth();
  const { data: buses, loading: busesLoading } = useBuses();
  const { data: routes } = useRoutes();
  const { data: depots } = useDepots();

  const [selectedRoute, setSelectedRoute] = useState<RouteId | "ALL">("ALL");
  const [selectedBusId, setSelectedBusId] = useState<string | null>(null);
  const [calcRouteId, setCalcRouteId] = useState<RouteId>("EV-1");
  const [fromStopId, setFromStopId] = useState<string>("ev1-malir-cantt");
  const [toStopId, setToStopId] = useState<string>("ev1-ftc");

  const activeCalcRoute = useMemo(
    () => routes.find((r) => r.id === calcRouteId) ?? routes[0],
    [routes, calcRouteId]
  );

  const stops = activeCalcRoute?.stops ?? [];
  const fromStop =
    stops.find((s) => s.id === fromStopId) ?? stops[0];
  const toStop =
    stops.find((s) => s.id === toStopId) ?? stops[stops.length - 1];

  const tripDistanceKm =
    fromStop && toStop
      ? Math.round(Math.abs(toStop.kmFromOrigin - fromStop.kmFromOrigin) * 10) / 10
      : 0;
  const computedFarePkr = calculateSmtaFarePkr(tripDistanceKm);

  const offlineDepots = depots.filter((d) => d.powerSource === "Offline");
  const fallbackBuses = buses.filter(
    (b) => b.isHybridFallback || b.activeStatus === "charging_needed"
  );

  const visibleBuses =
    selectedRoute === "ALL"
      ? buses
      : buses.filter((b) => b.routeId === selectedRoute);

  const handleRouteSelectForCalc = (routeId: RouteId) => {
    setCalcRouteId(routeId);
    const target = routes.find((r) => r.id === routeId);
    if (target && target.stops.length >= 2) {
      setFromStopId(target.stops[0].id);
      setToStopId(target.stops[target.stops.length - 1].id);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-slate-900/75 p-5 backdrop-blur">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            <span>KARACHI COMMUTER PORTAL • LIVE EV TELEMETRY</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            Peoples Bus EV Live Tracker &amp; Breeze Pass
          </h1>
          <p className="text-xs text-slate-400 sm:text-sm">
            EV-1 (Malir Cantt – Clifton) &amp; EV-3 (Check Post 5 – Numaish) •
            Official SMTA Fares: Rs. 80 (&le;15 km) / Rs. 120 (&gt;15 km)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-xl border border-white/10 bg-slate-950 p-1 text-xs">
            {(["ALL", "EV-1", "EV-3"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setSelectedRoute(r)}
                className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                  selectedRoute === r
                    ? "bg-emerald-400 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {r === "ALL" ? "All Routes" : r}
              </button>
            ))}
          </div>

          <CopilotDrawer
            buses={buses}
            routes={routes}
            chargingDepots={depots}
          />
        </div>
      </header>

      {(offlineDepots.length > 0 || fallbackBuses.length > 0) && (
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle
              className="h-4 w-4 shrink-0 text-amber-400"
              aria-hidden="true"
            />
            <span>
              <strong>Live Operations Alert:</strong>{" "}
              {offlineDepots.length > 0 &&
                `${offlineDepots.map((d) => d.name).join(", ")} on K-Electric Outage (Solar Backup hubs active). `}
              {fallbackBuses.length > 0 &&
                `${fallbackBuses
                  .map(
                    (b) =>
                      `${b.fleetNumber} (${
                        b.isHybridFallback ? "Hybrid Fallback" : "Low Battery Rerouting"
                      })`
                  )
                  .join(" • ")}`}
            </span>
          </div>
          <span className="rounded-lg bg-amber-400/20 px-2 py-0.5 font-mono text-[11px] text-amber-300">
            REAL-TIME SYNC
          </span>
        </motion.div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-7">
          <TransitMapClient
            buses={buses}
            routes={routes}
            chargingDepots={depots}
            selectedRouteId={selectedRoute}
            selectedBusId={selectedBusId}
            onSelectBus={(b) => setSelectedBusId(b.id)}
            className="h-[460px] w-full rounded-2xl overflow-hidden border border-white/10 bg-slate-900 shadow-2xl"
          />

          <div className="grid gap-3 sm:grid-cols-2">
            {depots.map((depot) => (
              <div
                key={depot.id}
                className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-3"
              >
                <div className="flex items-center gap-2.5">
                  <Zap
                    className={`h-4 w-4 ${
                      depot.powerSource === "KE_Grid"
                        ? "text-emerald-400"
                        : depot.powerSource === "Solar_Backup"
                          ? "text-amber-400"
                          : "text-rose-400"
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-semibold text-white">
                      {depot.name}
                    </p>
                    <p className="font-mono text-[11px] text-slate-400">
                      {depot.powerSource} • Solar {depot.solarReservePct}%
                    </p>
                  </div>
                </div>
                <span className="tabular-nums rounded-lg border border-white/10 bg-slate-950 px-2 py-1 font-mono text-xs text-slate-200">
                  {depot.availableChargers}/{depot.totalChargers} free
                </span>
              </div>
            ))}
          </div>
        </section>

        <aside className="space-y-5 lg:col-span-5">
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <Bus className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                Live EV Fleet ({visibleBuses.length})
              </h2>
              {busesLoading && (
                <RefreshCw
                  className="h-3.5 w-3.5 animate-spin text-slate-400"
                  aria-hidden="true"
                />
              )}
            </div>

            <div className="space-y-2.5">
              {visibleBuses.map((bus) => {
                const crowd = CROWD_BADGE[bus.crowdStatus];
                const isLow = bus.batteryPercent < 25;
                const isSelected = selectedBusId === bus.id;

                return (
                  <button
                    key={bus.id}
                    type="button"
                    onClick={() => setSelectedBusId(bus.id)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? "border-emerald-400 bg-slate-800/90"
                        : "border-white/10 bg-slate-950/70 hover:border-white/25"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-white">
                          {bus.fleetNumber}
                        </span>
                        <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                          {bus.routeId}
                        </span>
                        {bus.isHybridFallback && (
                          <span className="rounded-md bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                            Hybrid Fallback
                          </span>
                        )}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${crowd.className}`}
                      >
                        <Users className="h-3 w-3" aria-hidden="true" />
                        {crowd.label}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                      <span>
                        Next: <strong className="text-white">{bus.nextStopName}</strong>{" "}
                        <span className="tabular-nums text-emerald-300">
                          ({bus.etaMinutes} min)
                        </span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                          isLow ? "font-bold text-rose-400" : "text-emerald-300"
                        }`}
                      >
                        <Battery className="h-3.5 w-3.5" aria-hidden="true" />
                        {bus.batteryPercent}% • {bus.estimatedRangeKm} km
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <CreditCard
                className="h-4 w-4 text-sky-400"
                aria-hidden="true"
              />
              SMTA Fare Calculator &amp; Breeze Digital Pass
            </h2>

            <div className="mt-3 grid grid-cols-2 gap-2">
              {(["EV-1", "EV-3"] as const).map((rId) => (
                <button
                  key={rId}
                  type="button"
                  onClick={() => handleRouteSelectForCalc(rId)}
                  className={`rounded-xl border py-1.5 text-xs font-semibold transition ${
                    calcRouteId === rId
                      ? "border-sky-400 bg-sky-500/20 text-sky-200"
                      : "border-white/10 bg-slate-950 text-slate-400 hover:text-white"
                  }`}
                >
                  {rId}
                </button>
              ))}
            </div>

            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <label className="block text-[11px] text-slate-400">
                From Stop
                <select
                  value={fromStop?.id ?? ""}
                  onChange={(e) => setFromStopId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-2.5 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
                >
                  {stops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.kmFromOrigin} km)
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-[11px] text-slate-400">
                To Stop
                <select
                  value={toStop?.id ?? ""}
                  onChange={(e) => setToStopId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-2.5 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
                >
                  {stops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.kmFromOrigin} km)
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl border border-emerald-500/25 bg-gradient-to-br from-slate-950 to-emerald-950/40 p-3.5">
              <div className="space-y-1">
                <p className="text-[11px] uppercase tracking-wider text-slate-400">
                  Official SMTA EV Fare ({tripDistanceKm} km)
                </p>
                <p className="tabular-nums text-2xl font-extrabold text-emerald-400">
                  Rs. {computedFarePkr}
                </p>
                <p className="font-mono text-[11px] text-slate-300">
                  Breeze Card: {profile?.breezeCardNumber ?? "BRZ-KHI-2026"} •
                  Bal Rs. {profile?.breezeBalancePkr ?? 640}
                </p>
              </div>
              <div className="flex flex-col items-center rounded-xl border border-white/15 bg-white p-2 text-slate-950">
                <QrCode className="h-12 w-12" aria-hidden="true" />
                <span className="mt-0.5 font-mono text-[9px] font-bold">
                  QR / BREEZE
                </span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
