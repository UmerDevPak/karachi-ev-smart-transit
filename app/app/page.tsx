"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import { AlertTriangle, Sparkles } from "lucide-react";
import CopilotDrawer from "@/components/chat/CopilotDrawer";
import BoardingPass from "@/components/commuter/BoardingPass";
import RouteStrip from "@/components/commuter/RouteStrip";
import SafarGuardCard from "@/components/commuter/SafarGuardCard";
import TripPlanner from "@/components/commuter/TripPlanner";
import TransitMapClient from "@/components/map/TransitMapClient";
import BrtConstructionTracker from "@/components/ui/BrtConstructionTracker";
import LedBoard from "@/components/ui/LedBoard";
import { useAuth } from "@/context/AuthContext";
import {
  useBuses,
  useDepots,
  useRoutes,
  useTicket,
} from "@/hooks/useTransitData";
import { busHeadsign } from "@/lib/lines";
import { planSmartJourney } from "@/lib/routePlanner";
import { createBoardingPass } from "@/lib/transitActions";
import {
  WEEKLY_FARE_CAP_RIDES,
  type CrowdStatus,
  type JourneyPlan,
  type PassengerCategory,
  type RouteId,
  type UserLocation,
} from "@/types/transit";

const CROWD: Record<CrowdStatus, { label: string; className: string }> = {
  seats_available: { label: "Seats free", className: "text-ok" },
  standing: { label: "Standing only", className: "text-warn" },
  full: { label: "Full", className: "text-bad" },
};

const CARD = "rounded-xl border border-line bg-panel p-4 sm:p-5";

// The pass id lives in localStorage so the pass survives a reload.
const PASS_KEY = "khi_boarding_pass";
const PASS_EVENT = "khi-pass-change";

function subscribeToPass(onChange: () => void) {
  window.addEventListener(PASS_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(PASS_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function savePassId(id: string | null) {
  if (id) window.localStorage.setItem(PASS_KEY, id);
  else window.localStorage.removeItem(PASS_KEY);
  window.dispatchEvent(new Event(PASS_EVENT));
}

export default function CommuterAppPage() {
  const { profile } = useAuth();
  const { data: buses, loading: busesLoading, error: busesError } = useBuses();
  const { data: routes, error: routesError } = useRoutes();
  const { data: depots, error: depotsError } = useDepots();

  const [selectedRoute, setSelectedRoute] = useState<RouteId | "ALL">("ALL");
  const [selectedBusId, setSelectedBusId] = useState<string | null>(null);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [location, setLocation] = useState<UserLocation | null>(null);
  const [destination, setDestination] = useState("");
  const [category, setCategory] = useState<PassengerCategory>("regular");
  const [chosenPlanId, setChosenPlanId] = useState<string | null>(null);

  const passId = useSyncExternalStore(
    subscribeToPass,
    () => window.localStorage.getItem(PASS_KEY),
    () => null
  );
  const pass = useTicket(passId);

  const result = useMemo(
    () =>
      location
        ? planSmartJourney({
            origin: location,
            destinationName: destination,
            routes,
            buses,
          })
        : null,
    [location, destination, routes, buses]
  );
  const plan =
    result?.plans.find((p) => p.id === chosenPlanId) ?? result?.plans[0] ?? null;

  const weeklyRideCount = profile?.weeklyRideCount ?? 8;
  const greenPoints = profile?.greenPoints ?? 145;
  const co2SavedKg = profile?.co2SavedKg ?? 11.2;
  const fareCapUnlocked = weeklyRideCount >= WEEKLY_FARE_CAP_RIDES;
  const ridesLeft = WEEKLY_FARE_CAP_RIDES - weeklyRideCount;

  const nextBuses = buses
    .filter((b) => selectedRoute === "ALL" || b.routeId === selectedRoute)
    .sort((a, b) => a.etaMinutes - b.etaMinutes);
  const shownRoutes = routes.filter(
    (r) => selectedRoute === "ALL" || r.id === selectedRoute
  );

  const offlineDepots = depots.filter((d) => d.powerSource === "Offline");
  const gridlockBuses = buses.filter((b) => b.trafficAhead === "heavy_gridlock");
  const alerts = [
    offlineDepots.length > 0 &&
      `${offlineDepots.map((d) => d.name).join(", ")} has no grid power. Buses may charge elsewhere.`,
    gridlockBuses.length > 0 &&
      `Gridlock ahead of ${gridlockBuses.map((b) => b.fleetNumber).join(", ")}.`,
    ...buses
      .filter((b) => b.isHybridFallback || b.activeStatus === "charging_needed")
      .map((b) =>
        b.isHybridFallback
          ? `${b.fleetNumber} is running as a hybrid replacement.`
          : `${b.fleetNumber} is low on battery and may detour to charge.`
      ),
  ].filter((a): a is string => Boolean(a));

  const dataError = busesError ?? routesError ?? depotsError;

  const showBus = (id: string) => {
    setSelectedBusId(id);
    document.getElementById("live-map")?.scrollIntoView({ block: "nearest" });
  };

  const getPass = async (chosen: JourneyPlan) => {
    const ticket = await createBoardingPass(chosen, category);
    savePassId(ticket.id);
  };

  return (
    <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 pb-24 lg:px-6 lg:pt-5">
      <div className="lg:grid lg:grid-cols-[420px_minmax(0,1fr)] lg:gap-5">
        <div
          id="live-map"
          className="scroll-mt-28 lg:sticky lg:top-[70px] lg:order-2 lg:self-start"
        >
          <TransitMapClient
            buses={buses}
            routes={routes}
            chargingDepots={depots}
            selectedRouteId={selectedRoute}
            selectedBusId={selectedBusId}
            userLocation={location}
            journey={plan}
            onSelectBus={(b) => setSelectedBusId(b.id)}
            className="h-[46dvh] min-h-[300px] w-full overflow-hidden bg-inset lg:h-[calc(100dvh-90px)] lg:rounded-xl lg:border lg:border-line"
          />
        </div>

        {/* On phones this slides over the map like a sheet. */}
        <div className="relative z-10 -mt-5 space-y-5 rounded-t-2xl border-t border-line bg-paper px-3 pt-3 sm:px-6 lg:order-1 lg:mt-0 lg:rounded-none lg:border-0 lg:p-0">
          <span
            aria-hidden="true"
            className="mx-auto block h-1 w-10 rounded-full bg-muted/50 lg:hidden"
          />

          {dataError && (
            <p
              role="alert"
              className="rounded-lg border border-bad/50 bg-bad/10 p-3 text-sm text-bad"
            >
              {dataError}
            </p>
          )}

          {pass && <BoardingPass ticket={pass} onDismiss={() => savePassId(null)} />}

          <div className={CARD}>
            <TripPlanner
              routes={routes}
              location={location}
              onLocationChange={(next) => {
                setLocation(next);
                setChosenPlanId(null);
                setSelectedBusId(null);
              }}
              destination={destination}
              onDestinationChange={(name) => {
                setDestination(name);
                setChosenPlanId(null);
                setSelectedBusId(null);
              }}
              category={category}
              onCategoryChange={setCategory}
              result={result}
              plan={plan}
              onSelectPlan={setChosenPlanId}
              onGetPass={getPass}
            />
          </div>

          <section aria-labelledby="board" className={CARD}>
            <h2 id="board" className="text-2xl font-bold">
              Buses running now
            </h2>
            <div
              role="group"
              aria-label="Filter by line"
              className="mt-3 flex flex-wrap gap-2"
            >
              <button
                type="button"
                aria-pressed={selectedRoute === "ALL"}
                onClick={() => setSelectedRoute("ALL")}
                className={`min-h-[44px] rounded-lg border px-3 text-sm ${
                  selectedRoute === "ALL"
                    ? "border-ink bg-inset"
                    : "border-line text-muted"
                }`}
              >
                All lines
              </button>
              {routes.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={selectedRoute === r.id}
                  onClick={() => setSelectedRoute(r.id)}
                  className={`flex min-h-[44px] items-center rounded-lg border px-1.5 ${
                    selectedRoute === r.id ? "border-ink bg-inset" : "border-line"
                  }`}
                >
                  <LedBoard routeId={r.id} size="sm" />
                </button>
              ))}
            </div>

            {busesLoading && buses.length === 0 ? (
              <p className="mt-4 text-sm text-muted">Finding buses…</p>
            ) : nextBuses.length === 0 ? (
              <p className="mt-4 text-sm text-muted">
                No buses are reporting on this line right now. Choose All lines,
                or check again shortly.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {nextBuses.map((bus) => {
                  const crowd = CROWD[bus.crowdStatus];
                  return (
                    <li key={bus.id}>
                      <button
                        type="button"
                        aria-pressed={selectedBusId === bus.id}
                        onClick={() => showBus(bus.id)}
                        className={`flex w-full items-center gap-3 rounded-lg px-1 py-3 text-left hover:bg-inset ${
                          selectedBusId === bus.id ? "bg-inset" : ""
                        }`}
                      >
                        <span className="min-w-0 flex-1">
                          <LedBoard
                            routeId={bus.routeId}
                            headsign={busHeadsign(
                              bus,
                              routes.find((r) => r.id === bus.routeId)
                            )}
                            trailing={`${bus.batteryPercent}%`}
                            className="w-full"
                          />
                          <span className="mt-1.5 block truncate text-sm">
                            Next: {bus.nextStopName}
                          </span>
                          <span className="block text-sm text-muted">
                            <span className={crowd.className}>{crowd.label}</span>,{" "}
                            {bus.passengerCount}/{bus.capacity} on board, women&rsquo;s
                            seats {bus.womenSeatsAvailable ?? 0}
                            {(bus.delayMins ?? 0) > 0 && (
                              <span className="text-warn">
                                , {bus.delayMins} min late
                              </span>
                            )}
                          </span>
                        </span>
                        <span className="w-12 shrink-0 text-right font-mono leading-none">
                          <span className="block text-3xl font-bold tabular-nums">
                            {bus.etaMinutes}
                          </span>
                          <span className="text-xs text-muted">min</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      <div className="space-y-5 px-3 sm:px-6 lg:px-0">
        {alerts.length > 0 && (
          <div className="flex gap-3 rounded-xl border border-warn/40 bg-warn/10 p-4 text-sm">
            <AlertTriangle
              className="h-5 w-5 shrink-0 text-warn"
              aria-hidden="true"
            />
            <ul className="space-y-1">
              {alerts.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </div>
        )}

        <div className={`${CARD} space-y-8`}>
          {shownRoutes.map((route) => (
            <RouteStrip
              key={route.id}
              route={route}
              buses={buses}
              onSelectBus={(b) => showBus(b.id)}
            />
          ))}
        </div>

        <SafarGuardCard buses={buses} routes={routes} />

        <div className="grid items-start gap-5 lg:grid-cols-[1fr_360px]">
          <div className={CARD}>
            <BrtConstructionTracker />
          </div>

          <section aria-labelledby="miles" className={CARD}>
            <h2 id="miles" className="text-2xl font-bold">
              GreenMiles
            </h2>
            <p className="mt-1 text-sm text-muted">
              {fareCapUnlocked
                ? "You have done 10 rides this week and unlocked the weekly reward."
                : `${ridesLeft} more ${ridesLeft === 1 ? "ride" : "rides"} this week unlocks the weekly reward.`}
            </p>
            <div
              role="img"
              aria-label={`${weeklyRideCount} of ${WEEKLY_FARE_CAP_RIDES} rides`}
              className="mt-3 grid grid-cols-10 gap-1"
            >
              {Array.from({ length: WEEKLY_FARE_CAP_RIDES }).map((_, i) => (
                <span
                  key={i}
                  className={`h-4 rounded-sm ${i < weeklyRideCount ? "bg-ok" : "bg-inset"}`}
                />
              ))}
            </div>
            <p className="mt-3 font-mono text-sm tabular-nums">
              {greenPoints} points, {co2SavedKg} kg CO₂ saved
            </p>
          </section>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setCopilotOpen(true)}
        aria-label="Ask the assistant"
        className="fixed bottom-4 right-4 z-[1100] flex min-h-[52px] min-w-[52px] items-center justify-center gap-2 rounded-full border border-line bg-ink font-semibold sm:px-5 text-on-accent shadow-2xl"
      >
        <Sparkles className="h-5 w-5" aria-hidden="true" />
        <span className="hidden sm:inline">Ask the assistant</span>
      </button>
      <CopilotDrawer
        buses={buses}
        routes={routes}
        chargingDepots={depots}
        commuterPerks={{
          weeklyRideCount,
          greenPoints,
          co2SavedKg,
          fareCapUnlocked,
        }}
        userLocation={location}
        journey={plan}
        externalOpen={copilotOpen}
        onExternalOpenChange={setCopilotOpen}
        hideTriggerButton
      />
    </main>
  );
}
