"use client";

import React, { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  Award,
  Battery,
  Bus,
  Construction,
  CreditCard,
  Leaf,
  Map as MapIcon,
  MapPin,
  QrCode,
  RefreshCw,
  Sparkles,
  TrafficCone,
  Users,
  Zap,
} from "lucide-react";
import CopilotDrawer from "@/components/chat/CopilotDrawer";
import SafarGuardCard from "@/components/commuter/SafarGuardCard";
import TransitMapClient from "@/components/map/TransitMapClient";
import BrtConstructionTracker from "@/components/ui/BrtConstructionTracker";
import { useAuth } from "@/context/AuthContext";
import { useBuses, useDepots, useRoutes } from "@/hooks/useTransitData";
import { calculateSmtaFarePkr } from "@/lib/haversine";
import {
  BUS_SEATED_CAPACITY,
  BUS_WOMEN_SEATS_MAX,
  WEEKLY_FARE_CAP_RIDES,
  type CrowdStatus,
  type RouteId,
  type TrafficLevel,
} from "@/types/transit";

const CROWD_BADGE: Record<CrowdStatus, { label: string; className: string }> = {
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

const TRAFFIC_BADGE: Record<
  TrafficLevel,
  { label: string; className: string }
> = {
  clear: {
    label: "Clear",
    className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  },
  moderate: {
    label: "Moderate",
    className: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  },
  heavy_gridlock: {
    label: "Heavy Gridlock",
    className: "border-rose-500/40 bg-rose-500/20 text-rose-300",
  },
};

type PanelTab = "fleet" | "construction" | "perks";
type MobileView = "map" | "routes";

export default function CommuterAppPage() {
  const shouldReduceMotion = useReducedMotion();
  const { profile } = useAuth();
  const {
    data: buses,
    loading: busesLoading,
    error: busesError,
  } = useBuses();
  const { data: routes } = useRoutes();
  const {
    data: depots,
    loading: depotsLoading,
    error: depotsError,
  } = useDepots();

  const [selectedRoute, setSelectedRoute] = useState<RouteId | "ALL">("ALL");
  const [selectedBusId, setSelectedBusId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<PanelTab>("fleet");
  const [mobileSection, setMobileSection] = useState<MobileView>("map");
  const [copilotOpen, setCopilotOpen] = useState<boolean>(false);
  const [calcRouteId, setCalcRouteId] = useState<RouteId>("EV-1");
  const [fromStopId, setFromStopId] = useState<string>("ev1-malir-cantt");
  const [toStopId, setToStopId] = useState<string>("ev1-ftc");

  const activeCalcRoute = useMemo(
    () => routes.find((r) => r.id === calcRouteId) ?? routes[0],
    [routes, calcRouteId]
  );

  const stops = activeCalcRoute?.stops ?? [];
  const fromStop = stops.find((s) => s.id === fromStopId) ?? stops[0];
  const toStop =
    stops.find((s) => s.id === toStopId) ?? stops[stops.length - 1];

  const tripDistanceKm =
    fromStop && toStop
      ? Math.round(Math.abs(toStop.kmFromOrigin - fromStop.kmFromOrigin) * 10) /
        10
      : 0;
  const baseFarePkr = calculateSmtaFarePkr(tripDistanceKm);

  const weeklyRideCount = profile?.weeklyRideCount ?? 8;
  const greenPoints = profile?.greenPoints ?? 145;
  const co2SavedKg = profile?.co2SavedKg ?? 11.2;
  const fareCapUnlocked = weeklyRideCount >= WEEKLY_FARE_CAP_RIDES;
  const effectiveFarePkr = fareCapUnlocked ? baseFarePkr / 2 : baseFarePkr;
  const capProgressPct = Math.min(
    100,
    Math.round((weeklyRideCount / WEEKLY_FARE_CAP_RIDES) * 100)
  );

  const commuterPerks = useMemo(
    () => ({
      weeklyRideCount,
      greenPoints,
      co2SavedKg,
      fareCapUnlocked,
    }),
    [weeklyRideCount, greenPoints, co2SavedKg, fareCapUnlocked]
  );

  const offlineDepots = depots.filter((d) => d.powerSource === "Offline");
  const fallbackBuses = buses.filter(
    (b) => b.isHybridFallback || b.activeStatus === "charging_needed"
  );
  const gridlockBuses = buses.filter(
    (b) => b.trafficAhead === "heavy_gridlock"
  );

  const visibleBuses =
    selectedRoute === "ALL"
      ? buses
      : buses.filter((b) => b.routeId === selectedRoute);

  const dataError = busesError ?? depotsError;

  const handleRouteSelectForCalc = (routeId: RouteId) => {
    setCalcRouteId(routeId);
    const target = routes.find((r) => r.id === routeId);
    if (target && target.stops.length >= 2) {
      setFromStopId(target.stops[0].id);
      setToStopId(target.stops[target.stops.length - 1].id);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-3.5 py-4 sm:gap-6 sm:px-6 sm:py-6">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-900/75 p-4 backdrop-blur sm:p-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-emerald-400 sm:text-xs">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>KARACHI COMMUTER PORTAL • LIVE EV TELEMETRY</span>
          </div>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-white sm:text-2xl">
            Peoples Bus EV Live Tracker &amp; GreenMiles
          </h1>
          <p className="text-xs text-slate-400 sm:text-sm">
            EV-1 (Malir Cantt – Clifton) &amp; EV-3 (Check Post 5 – Numaish) •
            SMTA Fares: Rs. 80 / Rs. 120
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center justify-between gap-2.5 sm:w-auto sm:justify-end">
          <div className="flex rounded-xl border border-white/10 bg-slate-950 p-1 text-xs">
            {(["ALL", "EV-1", "EV-3"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setSelectedRoute(r)}
                className={`min-h-[40px] rounded-lg px-3 py-1.5 font-semibold transition ${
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
            commuterPerks={commuterPerks}
            externalOpen={copilotOpen}
            onExternalOpenChange={setCopilotOpen}
          />
        </div>
      </header>

      {/* Mobile-only (<lg) 3-way view toggle giving the map >=55dvh breathing room */}
      <div
        role="tablist"
        aria-label="Mobile Commuter View Switcher"
        className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/10 bg-slate-900/95 p-1.5 text-xs lg:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobileSection === "map"}
          onClick={() => setMobileSection("map")}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl font-bold transition ${
            mobileSection === "map"
              ? "bg-emerald-400 text-slate-950"
              : "text-slate-300 hover:bg-white/5 hover:text-white"
          }`}
        >
          <MapIcon className="h-4 w-4" aria-hidden="true" />
          <span>Map</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mobileSection === "routes"}
          onClick={() => setMobileSection("routes")}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl font-bold transition ${
            mobileSection === "routes"
              ? "bg-sky-400 text-slate-950"
              : "text-slate-300 hover:bg-white/5 hover:text-white"
          }`}
        >
          <Bus className="h-4 w-4" aria-hidden="true" />
          <span>Routes &amp; Perks</span>
        </button>

        <button
          type="button"
          onClick={() => setCopilotOpen(true)}
          className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/15 font-bold text-emerald-300 transition active:scale-[0.97]"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>AI Copilot</span>
        </button>
      </div>

      {dataError && (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-xs text-rose-200">
          <AlertTriangle
            className="h-4 w-4 shrink-0 text-rose-400"
            aria-hidden="true"
          />
          <span>Live telemetry sync issue: {dataError}</span>
        </div>
      )}

      {(offlineDepots.length > 0 ||
        fallbackBuses.length > 0 ||
        gridlockBuses.length > 0) && (
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
              aria-hidden="true"
            />
            <span>
              <strong>Live Operations Alert:</strong>{" "}
              {offlineDepots.length > 0 &&
                `${offlineDepots.map((d) => d.name).join(", ")} on KE Grid Outage (Solar Backup active). `}
              {gridlockBuses.length > 0 &&
                `Heavy Gridlock (+12m) reported ahead of ${gridlockBuses.map((b) => b.fleetNumber).join(", ")}. `}
              {fallbackBuses.length > 0 &&
                `${fallbackBuses
                  .map(
                    (b) =>
                      `${b.fleetNumber} (${
                        b.isHybridFallback
                          ? "Hybrid Fallback"
                          : "Low Battery Rerouting"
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
        <section
          className={`${
            mobileSection === "map" ? "block" : "hidden"
          } space-y-4 lg:col-span-7 lg:block`}
        >
          <TransitMapClient
            buses={buses}
            routes={routes}
            chargingDepots={depots}
            selectedRouteId={selectedRoute}
            selectedBusId={selectedBusId}
            onSelectBus={(b) => setSelectedBusId(b.id)}
            className="h-[58dvh] min-h-[380px] w-full overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-2xl lg:h-[460px]"
          />

          <SafarGuardCard buses={buses} routes={routes} />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {depotsLoading && depots.length === 0
              ? Array.from({ length: 2 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-16 animate-pulse rounded-2xl border border-white/10 bg-slate-900/70"
                  />
                ))
              : depots.map((depot) => (
                  <div
                    key={depot.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Zap
                        className={`h-4 w-4 shrink-0 ${
                          depot.powerSource === "KE_Grid"
                            ? "text-emerald-400"
                            : depot.powerSource === "Solar_Backup"
                              ? "text-amber-400"
                              : "text-rose-400"
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-white">
                          {depot.name}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {depot.powerSource} • Solar {depot.solarReservePct}%
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 tabular-nums rounded-lg border border-white/10 bg-slate-950 px-2 py-1 font-mono text-xs text-slate-200">
                      {depot.availableChargers}/{depot.totalChargers} free
                    </span>
                  </div>
                ))}
          </div>
        </section>

        <aside
          className={`${
            mobileSection === "routes" ? "block" : "hidden"
          } space-y-4 lg:col-span-5 lg:block`}
        >
          <div
            role="tablist"
            aria-label="Commuter Hub Panels"
            className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/10 bg-slate-900/90 p-1.5 text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "fleet"}
              onClick={() => setActiveTab("fleet")}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl font-semibold transition ${
                activeTab === "fleet"
                  ? "bg-emerald-400 text-slate-950"
                  : "text-slate-300 hover:bg-white/5 hover:text-white"
              }`}
            >
              <Bus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Live Fleet</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "construction"}
              onClick={() => setActiveTab("construction")}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl font-semibold transition ${
                activeTab === "construction"
                  ? "bg-amber-400 text-slate-950"
                  : "text-slate-300 hover:bg-white/5 hover:text-white"
              }`}
            >
              <Construction className="h-3.5 w-3.5" aria-hidden="true" />
              <span>BRT Tracker</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "perks"}
              onClick={() => setActiveTab("perks")}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl font-semibold transition ${
                activeTab === "perks"
                  ? "bg-sky-400 text-slate-950"
                  : "text-slate-300 hover:bg-white/5 hover:text-white"
              }`}
            >
              <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
              <span>GreenMiles</span>
            </button>
          </div>

          {activeTab === "fleet" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                    <Bus
                      className="h-4 w-4 text-emerald-400"
                      aria-hidden="true"
                    />
                    Live EV Fleet ({visibleBuses.length})
                  </h2>
                  {busesLoading && (
                    <RefreshCw
                      className="h-3.5 w-3.5 animate-spin text-slate-400"
                      aria-hidden="true"
                    />
                  )}
                </div>

                {busesLoading && buses.length === 0 ? (
                  <div className="space-y-2.5">
                    {Array.from({ length: 3 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="h-24 animate-pulse rounded-xl border border-white/10 bg-slate-950/70"
                      />
                    ))}
                  </div>
                ) : visibleBuses.length === 0 ? (
                  <p className="rounded-xl border border-white/10 bg-slate-950/60 p-4 text-xs text-slate-400">
                    No active EV buses reporting on this filter right now.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {visibleBuses.map((bus) => {
                      const crowd = CROWD_BADGE[bus.crowdStatus];
                      const trafficLevel: TrafficLevel =
                        bus.trafficAhead ?? "clear";
                      const traffic = TRAFFIC_BADGE[trafficLevel];
                      const isLow = bus.batteryPercent < 25;
                      const isSelected = selectedBusId === bus.id;
                      const seatedFree = Math.max(
                        0,
                        BUS_SEATED_CAPACITY - bus.passengerCount
                      );

                      return (
                        <button
                          key={bus.id}
                          type="button"
                          onClick={() => {
                            setSelectedBusId(bus.id);
                            setMobileSection("map");
                          }}
                          className={`w-full rounded-xl border p-3.5 text-left transition ${
                            isSelected
                              ? "border-emerald-400 bg-slate-800/90"
                              : "border-white/10 bg-slate-950/70 hover:border-white/25"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-bold text-white">
                                {bus.fleetNumber}
                              </span>
                              <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                                {bus.routeId}
                              </span>
                              {bus.isHybridFallback && (
                                <span className="rounded-md bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                  Hybrid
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
                              Next:{" "}
                              <strong className="text-white">
                                {bus.nextStopName}
                              </strong>{" "}
                              <span className="tabular-nums text-emerald-300">
                                ({bus.etaMinutes} min)
                              </span>
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                                isLow
                                  ? "font-bold text-rose-400"
                                  : "text-emerald-300"
                              }`}
                            >
                              <Battery
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              {bus.batteryPercent}%
                            </span>
                          </div>

                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-[11px]">
                            <span className="tabular-nums text-slate-300">
                              Load:{" "}
                              <strong className="text-white">
                                {bus.passengerCount}/{bus.capacity}
                              </strong>{" "}
                              (
                              {seatedFree > 0
                                ? `${seatedFree} seats`
                                : "standing"}
                              ) • Women:{" "}
                              <strong className="text-pink-300">
                                {bus.womenSeatsAvailable ?? 0}/
                                {BUS_WOMEN_SEATS_MAX}
                              </strong>
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${traffic.className}`}
                            >
                              <TrafficCone
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                              {traffic.label}
                              {(bus.delayMins ?? 0) > 0
                                ? ` +${bus.delayMins}m`
                                : ""}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4">
                <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                  <CreditCard
                    className="h-4 w-4 text-sky-400"
                    aria-hidden="true"
                  />
                  SMTA Fare Calculator &amp; Breeze Pass
                </h2>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  {(["EV-1", "EV-3"] as const).map((rId) => (
                    <button
                      key={rId}
                      type="button"
                      onClick={() => handleRouteSelectForCalc(rId)}
                      className={`min-h-[44px] rounded-xl border py-2 text-xs font-semibold transition ${
                        calcRouteId === rId
                          ? "border-sky-400 bg-sky-500/20 text-sky-200"
                          : "border-white/10 bg-slate-950 text-slate-400 hover:text-white"
                      }`}
                    >
                      {rId}
                    </button>
                  ))}
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <label className="block text-[11px] text-slate-400">
                    From Stop
                    <select
                      value={fromStop?.id ?? ""}
                      onChange={(e) => setFromStopId(e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/10 bg-slate-950 px-2.5 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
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
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/10 bg-slate-950 px-2.5 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
                    >
                      {stops.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.kmFromOrigin} km)
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="mt-4 rounded-xl border border-emerald-500/25 bg-gradient-to-br from-slate-950 to-emerald-950/40 p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-[11px] uppercase tracking-wider text-slate-400">
                        SMTA EV Fare ({tripDistanceKm} km)
                      </p>
                      <div className="flex flex-wrap items-baseline gap-2">
                        <p className="tabular-nums text-2xl font-extrabold text-emerald-400">
                          Rs. {effectiveFarePkr}
                        </p>
                        {fareCapUnlocked && (
                          <span className="rounded-md bg-emerald-400/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                            50% CAP (was Rs. {baseFarePkr})
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-[11px] text-slate-300">
                        {profile?.breezeCardNumber ?? "BRZ-KHI-2026"} • Bal Rs.{" "}
                        {profile?.breezeBalancePkr ?? 640}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-center rounded-xl border border-white/15 bg-white p-2 text-slate-950">
                      <QrCode className="h-11 w-11" aria-hidden="true" />
                      <span className="mt-0.5 font-mono text-[9px] font-bold">
                        QR / BREEZE
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 border-t border-white/10 pt-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                      <span className="font-semibold text-emerald-300">
                        Weekly Fare Cap ({weeklyRideCount}/
                        {WEEKLY_FARE_CAP_RIDES} rides)
                      </span>
                      <span className="tabular-nums font-mono text-slate-300">
                        {greenPoints} pts • {co2SavedKg} kg CO₂ saved
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all"
                        style={{ width: `${capProgressPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "construction" && (
            <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4">
              <BrtConstructionTracker />
            </div>
          )}

          {activeTab === "perks" && (
            <div className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/80 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                    <Award
                      className="h-4 w-4 text-emerald-400"
                      aria-hidden="true"
                    />
                    GreenMiles &amp; OMNY-Style Weekly Fare Cap
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Complete 10 weekly EV rides to unlock 50% Student/Regular
                    Loyalty Discount on Ride #11+
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-[10px] font-bold ${
                    fareCapUnlocked
                      ? "bg-emerald-400 text-slate-950"
                      : "bg-sky-500/20 text-sky-300"
                  }`}
                >
                  {fareCapUnlocked
                    ? "50% UNLOCKED"
                    : `${WEEKLY_FARE_CAP_RIDES - weeklyRideCount} RIDES LEFT`}
                </span>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-950/80 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    10-Ride Weekly Cap Progress
                  </span>
                  <span className="tabular-nums font-mono font-bold text-emerald-400">
                    {weeklyRideCount} / {WEEKLY_FARE_CAP_RIDES}
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-10 gap-1">
                  {Array.from({ length: WEEKLY_FARE_CAP_RIDES }).map((_, i) => (
                    <div
                      key={i}
                      className={`h-3 rounded-sm transition-colors ${
                        i < weeklyRideCount ? "bg-emerald-400" : "bg-slate-800"
                      }`}
                    />
                  ))}
                </div>
                <p className="mt-2.5 text-[11px] text-slate-400">
                  {fareCapUnlocked
                    ? "Ride #11+ active: Your EV-1 & EV-3 fares drop to Rs. 40 / Rs. 60 automatically on Breeze Card & QR Wallet."
                    : "Issue tickets on /conductor to watch your weekly ride count increment live in Firestore."}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4">
                  <p className="text-[11px] text-emerald-200/80">
                    GreenMiles Points
                  </p>
                  <p className="mt-1 tabular-nums text-2xl font-black text-emerald-300">
                    {greenPoints}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-300">
                    +15 pts/ride • +25 pts off-peak bonus
                  </p>
                </div>

                <div className="rounded-2xl border border-sky-500/25 bg-sky-500/10 p-4">
                  <p className="text-[11px] text-sky-200/80">
                    CO₂ Saved vs Petrol
                  </p>
                  <p className="mt-1 tabular-nums text-2xl font-black text-sky-300">
                    {co2SavedKg} kg
                  </p>
                  <p className="mt-1 text-[10px] text-slate-300">
                    Compared to petrol rickshaw / car
                  </p>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
