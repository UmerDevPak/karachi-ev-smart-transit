"use client";

import BatteryGauge from "@/components/driver/BatteryGauge";
import LedBoard from "@/components/ui/LedBoard";
import PageHeader from "@/components/ui/PageHeader";
import React, { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Accessibility,
  AlertOctagon,
  CheckCircle2,
  Sun,
  TrafficCone,
  Zap,
} from "lucide-react";
import {
  useBuses,
  useDepots,
  useRoutes,
  useTickets,
} from "@/hooks/useTransitData";
import { busHeadsign } from "@/lib/lines";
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
    activeStyle: "border-ok bg-ok text-on-accent",
  },
  {
    level: "moderate",
    label: "Moderate +5m",
    activeStyle: "border-warn bg-warn text-on-accent",
  },
  {
    level: "heavy_gridlock",
    label: "Heavy Gridlock +12m",
    activeStyle: "border-bad bg-bad text-on-accent",
  },
];

export default function DriverCockpitPage() {
  const shouldReduceMotion = useReducedMotion();
  const { data: buses, loading: busesLoading } = useBuses();
  const { data: depots, loading: depotsLoading } = useDepots();
  const { data: routes } = useRoutes();
  const { data: tickets } = useTickets(30);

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

  // Stops where a rider with a disability pass is waiting or getting off.
  const rampStops = activeBus
    ? [
        ...new Set(
          tickets
            .filter((t) => t.passengerCategory === "disabled")
            .flatMap((t) => {
              const waitingHere =
                t.status === "issued" &&
                t.routeId === activeBus.routeId &&
                (t.busId === activeBus.id || t.busId === "any");
              if (waitingHere) return [`${t.originStopName} (boarding)`];
              const onThisBus =
                t.status !== "voided" && t.verifiedByBusId === activeBus.id;
              if (!onThisBus) return [];
              const leavingAt =
                t.status === "validated" && t.transferStopName
                  ? t.transferStopName
                  : t.destinationStopName;
              return [`${leavingAt} (getting off)`];
            })
        ),
      ]
    : [];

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
    <main className="min-h-[100dvh] max-w-6xl mx-auto flex w-full flex-col gap-5 px-3.5 py-4 sm:gap-6 sm:px-6 sm:py-6">
      <PageHeader
        title="Driver cab"
        description="Battery, next stop, traffic reports and the nearest working charger."
        accent="border-warn"
      >
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          {buses.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => {
                setSelectedBusId(b.id);
                setFeedback(null);
              }}
              className={`min-h-[48px] rounded-lg border px-2 py-2 font-mono text-xs font-bold transition active:scale-[0.97] ${
                activeBus?.id === b.id
                  ? "border-ok bg-ok text-on-accent"
                  : b.batteryPercent < 25
                    ? "border-bad/40 bg-bad/10 text-bad"
                    : "border-line bg-paper text-muted hover:text-ink"
              }`}
            >
              {b.fleetNumber} ({b.batteryPercent}%)
            </button>
          ))}
        </div>
      </PageHeader>

      {isLowBattery && activeBus && (
        <motion.section
          initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-wrap items-center justify-between gap-4 rounded-lg border-2 border-bad bg-bad/10 p-4 shadow-lg  sm:p-5"
        >
          <div className="flex items-start gap-3">
            <AlertOctagon
              className="mt-0.5 h-7 w-7 shrink-0 animate-pulse text-bad"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-sm font-extrabold text-bad sm:text-base">
                CRITICAL LOW BATTERY (&lt;25%): {activeBus.fleetNumber} at{" "}
                <span className="tabular-nums">
                  {activeBus.batteryPercent}%
                </span>
              </h2>
              <p className="text-xs text-bad">
                Estimated range {activeBus.estimatedRangeKm} km.{" "}
                {offlineGridDepots.length > 0
                  ? `${offlineGridDepots.map((d) => d.name).join(", ")} is OFFLINE — Solar_Backup hubs prioritized below.`
                  : "Select the nearest active charging hub below to reserve a bay and reroute."}
              </p>
            </div>
          </div>
          <span className="rounded-xl bg-bad px-3 py-1.5 font-mono text-xs font-bold text-on-accent">
            {activeBus.activeStatus.toUpperCase()}
          </span>
        </motion.section>
      )}

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === "err"
              ? "border-bad/40 bg-bad/10 text-bad"
              : "border-ok/40 bg-ok/10 text-ok"
          }`}
        >
          <CheckCircle2
            className={`h-4 w-4 shrink-0 ${
              feedback.type === "err" ? "text-bad" : "text-ok"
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
              className="h-32 animate-pulse rounded-lg border border-line bg-panel"
            />
          ))}
        </section>
      ) : (
        activeBus && (
          <>
            <LedBoard
              routeId={activeBus.routeId}
              headsign={busHeadsign(
                activeBus,
                routes.find((r) => r.id === activeBus.routeId)
              )}
              size="lg"
              className="w-full"
            />

            {rampStops.length > 0 && (
              <section
                role="status"
                className="flex items-start gap-3 rounded-xl border-2 border-gps bg-gps/10 p-4"
              >
                <Accessibility
                  className="h-7 w-7 shrink-0 text-gps"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-lg font-bold">Lower the ramp</h2>
                  <p className="text-sm">{rampStops.join(", ")}</p>
                </div>
              </section>
            )}

            <section className="grid gap-5 rounded-xl border border-line bg-panel p-5 md:grid-cols-[260px_1fr] md:items-center">
              <BatteryGauge
                percent={activeBus.batteryPercent}
                rangeKm={activeBus.estimatedRangeKm}
              />
              <div className="space-y-6">
                <div>
                  <p className="text-sm text-muted">Next stop</p>
                  <p className="text-4xl font-bold leading-tight sm:text-5xl">
                    {activeBus.nextStopName}
                  </p>
                  <p className="mt-1 font-mono text-lg tabular-nums">
                    {activeBus.etaMinutes} min
                    {(activeBus.delayMins ?? 0) > 0 && (
                      <span className="text-warn">
                        , {activeBus.delayMins} min late
                      </span>
                    )}
                  </p>
                </div>
                <dl className="grid grid-cols-3 gap-3 border-t border-line pt-4">
                  {[
                    ["km/h", activeBus.speedKmh],
                    [`of ${activeBus.capacity} on board`, activeBus.passengerCount],
                    [
                      `of ${BUS_WOMEN_SEATS_MAX} women’s seats free`,
                      activeBus.womenSeatsAvailable ?? 0,
                    ],
                  ].map(([label, value]) => (
                    <div key={label} className="flex flex-col-reverse justify-end">
                      <dt className="text-xs text-muted">{label}</dt>
                      <dd className="font-mono text-3xl font-bold tabular-nums">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>

            <section className="rounded-lg border border-line bg-panel p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                    <TrafficCone
                      className="h-4 w-4 text-warn"
                      aria-hidden="true"
                    />
                    Report traffic ahead ({activeBus.fleetNumber})
                  </h2>
                  <p className="text-xs text-muted">
                    Riders see the delay on the map and in their arrival times.
                  </p>
                </div>
                <span className="rounded-lg border border-line bg-paper px-2.5 py-1 font-mono text-xs text-ink">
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
                          : "border-line bg-paper text-muted hover:border-line"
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

      <section className="rounded-lg border border-line bg-panel p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-ink">
              Nearest working chargers
            </h2>
            <p className="text-xs text-muted">
              Depots without power or a free bay are hidden.
            </p>
          </div>
          {activeBus?.assignedDepotId && (
            <span className="rounded-xl border border-ok/30 bg-ok/10 px-3 py-1 font-mono text-xs text-ok">
              Assigned: {activeBus.assignedDepotId}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {depotsLoading && depots.length === 0 ? (
            Array.from({ length: 2 }).map((_, i) => (
              <div
                key={i}
                className="h-36 animate-pulse rounded-lg border border-line bg-paper"
              />
            ))
          ) : (
            rankedDepots.map((item) => {
              const { depot, distanceKm, isSolarBackup, recommended, reason } =
                item;
              return (
                <div
                  key={depot.id}
                  className={`flex flex-col justify-between gap-4 rounded-lg border p-4 ${
                    recommended && isSolarBackup
                      ? "border-warn bg-warn/10"
                      : recommended
                        ? "border-ok bg-ok/10"
                        : "border-line bg-paper"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-ink">
                          {depot.name}
                        </h3>
                        {isSolarBackup ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-warn/15 px-2 py-0.5 text-[11px] font-bold text-warn">
                            <Sun className="h-3 w-3" aria-hidden="true" />
                            Solar_Backup
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-ok/15 px-2 py-0.5 text-[11px] font-bold text-ok">
                            <Zap className="h-3 w-3" aria-hidden="true" />
                            KE_Grid
                          </span>
                        )}
                        {recommended && (
                          <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-bold text-on-accent">
                            RECOMMENDED
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-muted">{reason}</p>
                    </div>

                    <div className="shrink-0 text-right font-mono">
                      <p className="tabular-nums text-lg font-bold text-ink">
                        {distanceKm} km
                      </p>
                      <p className="tabular-nums text-[11px] text-muted">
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
                    className="min-h-[48px] w-full rounded-xl bg-ok py-2.5 text-xs font-extrabold text-on-accent transition hover:bg-ok active:scale-[0.98] disabled:opacity-50"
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
            <p className="text-xs text-bad">
              No active charging depots currently available. Restore a depot in
              /depot Simulator.
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
