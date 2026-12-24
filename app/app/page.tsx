"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, QrCode } from "lucide-react";
import CopilotDrawer from "@/components/chat/CopilotDrawer";
import RouteStrip from "@/components/commuter/RouteStrip";
import SafarGuardCard from "@/components/commuter/SafarGuardCard";
import TransitMapClient from "@/components/map/TransitMapClient";
import PageHeader from "@/components/ui/PageHeader";
import BrtConstructionTracker from "@/components/ui/BrtConstructionTracker";
import { useAuth } from "@/context/AuthContext";
import { useBuses, useDepots, useRoutes } from "@/hooks/useTransitData";
import { calculateSmtaFarePkr } from "@/lib/haversine";
import {
  BUS_WOMEN_SEATS_MAX,
  WEEKLY_FARE_CAP_RIDES,
  type CrowdStatus,
  type RouteId,
  type TrafficLevel,
} from "@/types/transit";

const CROWD: Record<CrowdStatus, { label: string; className: string }> = {
  seats_available: { label: "Seats free", className: "text-ok" },
  standing: { label: "Standing only", className: "text-warn" },
  full: { label: "Full", className: "text-bad" },
};

const TRAFFIC: Record<TrafficLevel, string> = {
  clear: "",
  moderate: "Slow traffic",
  heavy_gridlock: "Gridlock",
};

const CARD = "rounded-lg border border-line bg-panel p-4 sm:p-5";
const SELECT =
  "mt-1 min-h-[48px] w-full rounded-md border border-line bg-panel px-3 text-base font-medium text-ink";

export default function CommuterAppPage() {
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

  const nextBuses = [...visibleBuses].sort((a, b) => a.etaMinutes - b.etaMinutes);
  const shownRoutes = routes.filter(
    (r) => selectedRoute === "ALL" || r.id === selectedRoute
  );
  const alerts = [
    offlineDepots.length > 0 &&
      `${offlineDepots.map((d) => d.name).join(", ")} has no grid power. Buses may charge elsewhere.`,
    gridlockBuses.length > 0 &&
      `Gridlock ahead of ${gridlockBuses.map((b) => b.fleetNumber).join(", ")}.`,
    ...fallbackBuses.map((b) =>
      b.isHybridFallback
        ? `${b.fleetNumber} is running as a hybrid replacement.`
        : `${b.fleetNumber} is low on battery and may detour to charge.`
    ),
  ].filter(Boolean);

  const selectBus = (id: string) => {
    setSelectedBusId(id);
    document
      .getElementById("live-map")
      ?.scrollIntoView({ block: "nearest" });
  };

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-3 py-4 sm:px-6 sm:py-6">
      <PageHeader
        title="Where is my bus?"
        description="Peoples Bus electric routes, live. Rs. 80 up to 15 km, Rs. 120 beyond."
      >
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div role="group" aria-label="Route filter" className="flex gap-1">
            {(["ALL", "EV-1", "EV-3"] as const).map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={selectedRoute === r}
                onClick={() => setSelectedRoute(r)}
                className={`min-h-[44px] rounded-md border px-4 text-sm font-semibold ${
                  selectedRoute === r
                    ? "border-ink bg-ink text-white"
                    : "border-line bg-panel text-ink hover:border-ink"
                }`}
              >
                {r === "ALL" ? "Both routes" : r}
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
      </PageHeader>

      {dataError && (
        <p role="alert" className="rounded-md border border-bad bg-bad/10 p-3 text-sm text-bad">
          Live data could not load: {dataError}
        </p>
      )}

      {alerts.length > 0 && (
        <div className="flex gap-3 rounded-md border-l-8 border-warn bg-warn/10 p-3 text-sm text-ink">
          <AlertTriangle className="h-5 w-5 shrink-0 text-warn" aria-hidden="true" />
          <ul className="space-y-0.5">
            {alerts.map((a) => (
              <li key={String(a)}>{a}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <div id="live-map" className="scroll-mt-28 lg:col-span-8">
          <TransitMapClient
            buses={buses}
            routes={routes}
            chargingDepots={depots}
            selectedRouteId={selectedRoute}
            selectedBusId={selectedBusId}
            onSelectBus={(b) => setSelectedBusId(b.id)}
            className="h-[52dvh] min-h-[340px] w-full overflow-hidden rounded-lg border border-line bg-inset lg:h-[560px]"
          />
        </div>

        <section aria-labelledby="board" className="overflow-hidden rounded-lg border border-line bg-panel lg:col-span-4 lg:h-[560px] lg:overflow-y-auto">
          <h2 id="board" className="sticky top-0 bg-ink px-4 py-2.5 text-xl font-bold text-white">
            Next buses
          </h2>
          {busesLoading && buses.length === 0 ? (
            <p className="p-4 text-sm text-muted">Finding buses…</p>
          ) : nextBuses.length === 0 ? (
            <p className="p-4 text-sm text-muted">
              No buses are reporting on this route. Choose "Both routes" or check again shortly.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {nextBuses.map((bus) => {
                const crowd = CROWD[bus.crowdStatus];
                const color = routes.find((r) => r.id === bus.routeId)?.colorHex;
                return (
                  <li key={bus.id}>
                    <button
                      type="button"
                      aria-pressed={selectedBusId === bus.id}
                      onClick={() => selectBus(bus.id)}
                      className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-paper ${
                        selectedBusId === bus.id ? "bg-inset" : ""
                      }`}
                    >
                      <span
                        className="w-14 shrink-0 rounded py-1 text-center font-display text-lg font-bold text-white"
                        style={{ backgroundColor: color }}
                      >
                        {bus.routeId}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-ink">
                          {bus.nextStopName}
                        </span>
                        <span className="block text-sm">
                          <span className={`font-semibold ${crowd.className}`}>{crowd.label}</span>
                          <span className="text-muted">
                            {" "}({bus.passengerCount}/{bus.capacity}), women's seats {bus.womenSeatsAvailable ?? 0}/{BUS_WOMEN_SEATS_MAX}
                          </span>
                        </span>
                        <span className="block text-xs text-muted">
                          {bus.fleetNumber}, battery {bus.batteryPercent}%
                          {bus.isHybridFallback ? ", hybrid" : ""}
                          {TRAFFIC[bus.trafficAhead ?? "clear"] && (
                            <span className="text-warn">
                              {" "}{TRAFFIC[bus.trafficAhead ?? "clear"]} +{bus.delayMins ?? 0} min
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="shrink-0 text-right font-display font-bold leading-none text-ink">
                        <span className="block text-4xl tabular-nums">{bus.etaMinutes}</span>
                        <span className="text-sm text-muted">min</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <div className={`${CARD} space-y-6`}>
        {shownRoutes.map((route) => (
          <RouteStrip
            key={route.id}
            route={route}
            buses={buses}
            onSelectBus={(b) => selectBus(b.id)}
          />
        ))}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section aria-labelledby="fare" className={CARD}>
          <h2 id="fare" className="text-2xl font-bold">Your fare</h2>
          <div role="group" aria-label="Fare route" className="mt-3 flex gap-1">
            {(["EV-1", "EV-3"] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={calcRouteId === id}
                onClick={() => handleRouteSelectForCalc(id)}
                className={`min-h-[44px] flex-1 rounded-md border text-sm font-semibold ${
                  calcRouteId === id ? "border-ink bg-ink text-white" : "border-line text-ink"
                }`}
              >
                {id}
              </button>
            ))}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-sm text-muted">
              From
              <select value={fromStop?.id ?? ""} onChange={(e) => setFromStopId(e.target.value)} className={SELECT}>
                {stops.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </label>
            <label className="text-sm text-muted">
              To
              <select value={toStop?.id ?? ""} onChange={(e) => setToStopId(e.target.value)} className={SELECT}>
                {stops.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-4 flex items-end justify-between gap-3 border-t-2 border-dashed border-line pt-4">
            <div>
              <p className="font-display text-5xl font-bold tabular-nums text-ink">
                Rs. {effectiveFarePkr}
              </p>
              <p className="text-sm text-muted">
                {tripDistanceKm} km
                {fareCapUnlocked ? `, half price (was Rs. ${baseFarePkr})` : ""}
              </p>
              <p className="mt-1 text-sm text-muted">
                Breeze {profile?.breezeCardNumber ?? "BRZ-KHI-2026"}, balance Rs. {profile?.breezeBalancePkr ?? 640}
              </p>
            </div>
            <div className="flex flex-col items-center text-ink">
              <QrCode className="h-16 w-16" aria-hidden="true" />
              <span className="text-xs">Sample pass</span>
            </div>
          </div>
        </section>

        <SafarGuardCard buses={buses} routes={routes} />

        <section aria-labelledby="miles" className={CARD}>
          <h2 id="miles" className="text-2xl font-bold">GreenMiles</h2>
          <p className="mt-1 text-sm text-muted">
            {fareCapUnlocked
              ? "You've done 10 rides this week, so further rides are half price."
              : `${WEEKLY_FARE_CAP_RIDES - weeklyRideCount} more ${WEEKLY_FARE_CAP_RIDES - weeklyRideCount === 1 ? "ride" : "rides"} this week and the rest are half price.`}
          </p>
          <div
            role="img"
            aria-label={`${weeklyRideCount} of ${WEEKLY_FARE_CAP_RIDES} rides`}
            className="mt-3 grid grid-cols-10 gap-1"
          >
            {Array.from({ length: WEEKLY_FARE_CAP_RIDES }).map((_, i) => (
              <span key={i} className={`h-4 rounded-sm ${i < weeklyRideCount ? "bg-ok" : "bg-inset"}`} />
            ))}
          </div>
          <p className="mt-3 text-sm text-ink">
            <strong>{greenPoints}</strong> points, <strong>{co2SavedKg} kg</strong> CO₂ saved
          </p>
        </section>

        <div className={CARD}>
          <BrtConstructionTracker />
        </div>
      </div>
    </main>
  );
}
