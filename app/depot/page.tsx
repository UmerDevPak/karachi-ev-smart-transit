"use client";

import PageHeader from "@/components/ui/PageHeader";
import React, { useEffect, useRef, useState } from "react";
import {
  BatteryWarning,
  Bus,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sun,
  TrafficCone,
  Zap,
} from "lucide-react";
import { useBuses, useDepots, useRoutes } from "@/hooks/useTransitData";
import { resetDemoFirestore } from "@/lib/seedData";
import {
  setBusBattery,
  setBusTraffic,
  setDepotPowerSource,
  stepBusesAlongRoutes,
  toggleHybridFallback,
} from "@/lib/transitActions";
import type { DepotPowerSource, TrafficLevel } from "@/types/transit";

const POWER_SOURCES: readonly DepotPowerSource[] = [
  "KE_Grid",
  "Solar_Backup",
  "Offline",
];

const TRAFFIC_OPTIONS: readonly {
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
    label: "Mod +5m",
    activeStyle: "border-warn bg-warn text-on-accent",
  },
  {
    level: "heavy_gridlock",
    label: "Gridlock +12m",
    activeStyle: "border-bad bg-bad text-ink",
  },
];

export default function DepotAdminSimulatorPage() {
  const { data: buses, loading: busesLoading } = useBuses();
  const { data: routes } = useRoutes();
  const { data: depots, loading: depotsLoading } = useDepots();

  const [simRunning, setSimRunning] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const busesRef = useRef(buses);
  const routesRef = useRef(routes);
  busesRef.current = buses;
  routesRef.current = routes;

  useEffect(() => {
    if (!simRunning) return;
    // AGENTS.md Blaze throttle guardrail: >= 1500ms automated GPS write loop.
    const timer = window.setInterval(() => {
      void stepBusesAlongRoutes(busesRef.current, routesRef.current);
    }, 1500);
    return () => window.clearInterval(timer);
  }, [simRunning]);

  const handleResetDemo = async () => {
    setSimRunning(false);
    setResetting(true);
    setStatusMsg(null);
    try {
      await resetDemoFirestore();
      setStatusMsg({
        type: "ok",
        text: "Demo Firestore restored to pristine Karachi EV-1/EV-3 & Mehran Depot state.",
      });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text:
          err instanceof Error
            ? err.message
            : "Failed to reset demo database.",
      });
    } finally {
      setResetting(false);
    }
  };

  const handleDepotPower = async (
    depotId: string,
    depotName: string,
    source: DepotPowerSource
  ) => {
    const key = `depot-${depotId}-${source}`;
    setPendingActionId(key);
    try {
      await setDepotPowerSource(depotId, source);
      setStatusMsg({
        type: "ok",
        text: `${depotName} switched to ${source}.`,
      });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to switch power.",
      });
    } finally {
      setPendingActionId(null);
    }
  };

  const handleBusTraffic = async (busId: string, level: TrafficLevel) => {
    const key = `traffic-${busId}-${level}`;
    setPendingActionId(key);
    try {
      await setBusTraffic(busId, level);
      setStatusMsg({
        type: "ok",
        text: `${busId} traffic set to ${level.replace("_", " ")}.`,
      });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to update traffic.",
      });
    } finally {
      setPendingActionId(null);
    }
  };

  const handleHybridToggle = async (busId: string, enable: boolean) => {
    const key = `hybrid-${busId}`;
    setPendingActionId(key);
    try {
      await toggleHybridFallback(busId, enable);
      setStatusMsg({
        type: "ok",
        text: enable
          ? `Hybrid Fallback dispatched for ${busId}.`
          : `${busId} reverted to electric route mode.`,
      });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text:
          err instanceof Error ? err.message : "Failed to toggle fallback.",
      });
    } finally {
      setPendingActionId(null);
    }
  };

  const handleBatteryChange = async (busId: string, pct: number) => {
    try {
      await setBusBattery(busId, pct);
      setStatusMsg({
        type: "ok",
        text: `${busId} battery updated to ${pct}%${pct < 25 ? " (Low-Battery Alert active)" : ""}.`,
      });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to update battery.",
      });
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-3.5 py-4 sm:gap-6 sm:px-6 sm:py-6">
      <PageHeader
        title="Depot control"
        description="Switch depot power, move the fleet and set up demo situations."
        accent="border-bad"
      >
        <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row">
          <button
            type="button"
            onClick={() => {
              setSimRunning((prev) => {
                const next = !prev;
                setStatusMsg({
                  type: "ok",
                  text: next
                    ? "1500ms automated GPS movement loop started."
                    : "GPS movement loop paused.",
                });
                return next;
              });
            }}
            className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition active:scale-[0.97] ${
              simRunning
                ? "bg-warn text-on-accent hover:bg-warn"
                : "bg-ok text-on-accent hover:bg-ok"
            }`}
          >
            {simRunning ? (
              <>
                <Pause className="h-4 w-4" aria-hidden="true" />
                <span>Pause 1500ms GPS Loop</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>Play 1500ms GPS Loop</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={resetting}
            onClick={handleResetDemo}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-line bg-paper px-4 py-2.5 text-xs font-bold text-ink transition hover:border-bad hover:text-bad active:scale-[0.97] disabled:opacity-50"
          >
            <RotateCcw
              className={`h-4 w-4 ${resetting ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{resetting ? "Resetting..." : "Reset Demo Database"}</span>
          </button>
        </div>
      </PageHeader>

      {statusMsg && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            statusMsg.type === "err"
              ? "border-bad/40 bg-bad/10 text-bad"
              : "border-ok/40 bg-ok/10 text-ok"
          }`}
        >
          <CheckCircle2
            className={`h-4 w-4 shrink-0 ${
              statusMsg.type === "err" ? "text-bad" : "text-ok"
            }`}
            aria-hidden="true"
          />
          <span>{statusMsg.text}</span>
        </div>
      )}

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
          <Zap className="h-4 w-4 text-warn" aria-hidden="true" />
          Charging Depots &amp; K-Electric Grid Outage Simulator
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {depotsLoading && depots.length === 0
            ? Array.from({ length: 2 }).map((_, i) => (
                <div
                  key={i}
                  className="h-40 animate-pulse rounded-lg border border-line bg-panel"
                />
              ))
            : depots.map((depot) => (
                <div
                  key={depot.id}
                  className={`rounded-lg border p-4 sm:p-5 ${
                    depot.powerSource === "Offline"
                      ? "border-bad/50 bg-bad/10"
                      : depot.powerSource === "Solar_Backup"
                        ? "border-warn/40 bg-warn/10"
                        : "border-line bg-panel"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-ink">
                        {depot.name}
                      </h3>
                      <p className="mt-1 font-mono text-xs text-muted">
                        Chargers: {depot.availableChargers}/
                        {depot.totalChargers} • {depot.gridVoltageKv} kV • Solar{" "}
                        {depot.solarReservePct}%
                      </p>
                    </div>
                    <span className="shrink-0 rounded-lg bg-paper px-2.5 py-1 font-mono text-xs font-bold text-ink">
                      {depot.powerSource}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {POWER_SOURCES.map((source) => {
                      const isActive = depot.powerSource === source;
                      const key = `depot-${depot.id}-${source}`;
                      const activeStyle =
                        source === "KE_Grid"
                          ? "border-ok bg-ok text-on-accent"
                          : source === "Solar_Backup"
                            ? "border-warn bg-warn text-on-accent"
                            : "border-bad bg-bad text-ink";

                      return (
                        <button
                          key={source}
                          type="button"
                          disabled={pendingActionId === key}
                          onClick={() =>
                            void handleDepotPower(depot.id, depot.name, source)
                          }
                          className={`inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-bold transition active:scale-[0.97] disabled:opacity-50 ${
                            isActive
                              ? activeStyle
                              : "border-line bg-paper text-muted hover:border-line"
                          }`}
                        >
                          {source === "Solar_Backup" && (
                            <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {source === "Offline" && (
                            <ShieldAlert
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          )}
                          {source === "KE_Grid" && (
                            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {pendingActionId === key ? "Syncing..." : source}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
          <Bus className="h-4 w-4 text-ok" aria-hidden="true" />
          Live Fleet Battery, Traffic Ahead &amp; Hybrid Fallback Dispatch
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {busesLoading && buses.length === 0
            ? Array.from({ length: 2 }).map((_, i) => (
                <div
                  key={i}
                  className="h-56 animate-pulse rounded-lg border border-line bg-panel"
                />
              ))
            : buses.map((bus) => {
                const isLow = bus.batteryPercent < 25;
                const hybridKey = `hybrid-${bus.id}`;
                return (
                  <div
                    key={bus.id}
                    className="rounded-lg border border-line bg-panel p-4 sm:p-5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-base font-bold text-ink">
                            {bus.fleetNumber}
                          </span>
                          <span className="rounded-md bg-inset px-2 py-0.5 font-mono text-xs text-ink">
                            {bus.routeId}
                          </span>
                          <span className="rounded-md bg-paper px-2 py-0.5 font-mono text-[11px] text-muted">
                            {bus.passengerCount}/{bus.capacity} pax
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted">
                          Next: {bus.nextStopName} • Status: {bus.activeStatus}
                        </p>
                      </div>

                      <span
                        className={`inline-flex shrink-0 items-center gap-1 tabular-nums font-mono text-lg font-extrabold ${
                          isLow ? "text-bad" : "text-ok"
                        }`}
                      >
                        {isLow && (
                          <BatteryWarning
                            className="h-4 w-4"
                            aria-hidden="true"
                          />
                        )}
                        {bus.batteryPercent}%
                      </span>
                    </div>

                    <label className="mt-4 block text-xs text-muted">
                      Drag Battery % (drops &lt;25% trigger Driver emergency
                      alert)
                      <input
                        type="range"
                        min={5}
                        max={100}
                        value={bus.batteryPercent}
                        onChange={(e) =>
                          void handleBatteryChange(
                            bus.id,
                            Number(e.target.value)
                          )
                        }
                        className="mt-2 h-8 w-full cursor-pointer accent-ok"
                      />
                    </label>

                    <div className="mt-3">
                      <p className="mb-1.5 flex items-center gap-1 text-[11px] font-medium text-muted">
                        <TrafficCone
                          className="h-3.5 w-3.5 text-warn"
                          aria-hidden="true"
                        />
                        Traffic Ahead Simulator
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {TRAFFIC_OPTIONS.map((opt) => {
                          const isActive =
                            (bus.trafficAhead ?? "clear") === opt.level;
                          const tKey = `traffic-${bus.id}-${opt.level}`;
                          return (
                            <button
                              key={opt.level}
                              type="button"
                              disabled={pendingActionId === tKey}
                              onClick={() =>
                                void handleBusTraffic(bus.id, opt.level)
                              }
                              className={`min-h-[44px] rounded-xl border px-2 py-2 text-xs font-bold transition active:scale-[0.97] disabled:opacity-50 ${
                                isActive
                                  ? opt.activeStyle
                                  : "border-line bg-paper text-muted hover:border-line"
                              }`}
                            >
                              {pendingActionId === tKey
                                ? "Syncing..."
                                : opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <span className="text-xs text-muted">
                        Range: {bus.estimatedRangeKm} km • Women:{" "}
                        {bus.womenSeatsAvailable ?? 0}/12
                      </span>
                      <button
                        type="button"
                        disabled={pendingActionId === hybridKey}
                        onClick={() =>
                          void handleHybridToggle(
                            bus.id,
                            !bus.isHybridFallback
                          )
                        }
                        className={`min-h-[48px] rounded-xl border px-3.5 py-2 text-xs font-bold transition active:scale-[0.97] disabled:opacity-50 ${
                          bus.isHybridFallback
                            ? "border-warn bg-warn text-on-accent"
                            : "border-line bg-paper text-ink hover:border-warn/50"
                        }`}
                      >
                        {pendingActionId === hybridKey
                          ? "Updating..."
                          : bus.isHybridFallback
                            ? "Hybrid Fallback Active"
                            : "Dispatch Hybrid Fallback"}
                      </button>
                    </div>
                  </div>
                );
              })}
        </div>
      </section>
    </main>
  );
}
