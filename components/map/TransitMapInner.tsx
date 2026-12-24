"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import React, { useEffect } from "react";
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import type {
  BusTelemetry,
  ChargingDepot,
  RouteId,
  TransitRoute,
} from "@/types/transit";

export interface TransitMapProps {
  buses?: BusTelemetry[];
  routes?: TransitRoute[];
  chargingDepots?: ChargingDepot[];
  selectedRouteId?: RouteId | "ALL";
  selectedBusId?: string | null;
  pickupStopHighlight?: { lat: number; lng: number; name: string } | null;
  onSelectBus?: (bus: BusTelemetry) => void;
  center?: [number, number];
  zoom?: number;
  className?: string;
}

const KARACHI_CENTER: [number, number] = [24.884, 67.115];

function MapFocusController({ center }: { center?: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    if (!center) return;
    map.panTo(center, { animate: true, duration: 0.45 });
  }, [center, map]);
  return null;
}

function MapResizeController() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    const initialTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 100);

    let rafId: number | null = null;
    const observer = new ResizeObserver(() => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        map.invalidateSize();
      });
    });
    observer.observe(container);

    return () => {
      window.clearTimeout(initialTimer);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [map]);
  return null;
}

function createBusDivIcon(bus: BusTelemetry, isSelected: boolean): L.DivIcon {
  const isLow = bus.batteryPercent < 25;
  const crowdColor =
    bus.crowdStatus === "seats_available"
      ? "#10b981"
      : bus.crowdStatus === "standing"
        ? "#f59e0b"
        : "#ef4444";

  const borderColor = isSelected
    ? "#ffffff"
    : bus.trafficAhead === "heavy_gridlock"
      ? "#ef4444"
      : isLow
        ? "#ef4444"
        : "#10b981";

  const badgeBg = isLow ? "rgba(127,29,29,0.95)" : "rgba(2,6,23,0.94)";

  const trafficChip =
    bus.trafficAhead === "heavy_gridlock"
      ? `<span style="background:#ef4444;color:#ffffff;padding:0 4px;border-radius:4px;font-size:9px;">+${bus.delayMins || 12}m</span>`
      : bus.trafficAhead === "moderate"
        ? `<span style="background:#f59e0b;color:#020617;padding:0 4px;border-radius:4px;font-size:9px;">+${bus.delayMins || 5}m</span>`
        : "";

  const html = `
    <div style="
      display:inline-flex;
      align-items:center;
      gap:5px;
      padding:4px 8px;
      border-radius:9999px;
      background:${badgeBg};
      border:2px solid ${borderColor};
      box-shadow:0 8px 20px rgba(0,0,0,0.55);
      color:#f8fafc;
      font-size:11px;
      font-weight:700;
      white-space:nowrap;
      transform:translate(-50%,-50%);
    ">
      <span style="width:8px;height:8px;border-radius:9999px;background:${crowdColor};display:inline-block;"></span>
      <span>${bus.fleetNumber}</span>
      <span style="color:${isLow ? "#fca5a5" : "#6ee7b7"};font-family:monospace;">${bus.batteryPercent}%</span>
      ${trafficChip}
      ${bus.isHybridFallback ? '<span style="background:#f59e0b;color:#020617;padding:0 4px;border-radius:4px;font-size:9px;">HYB</span>' : ""}
    </div>
  `;

  return L.divIcon({
    html,
    className: "leaflet-div-icon",
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createDepotDivIcon(depot: ChargingDepot): L.DivIcon {
  const palette =
    depot.powerSource === "KE_Grid"
      ? { bg: "#064e3b", border: "#10b981", tag: "KE" }
      : depot.powerSource === "Solar_Backup"
        ? { bg: "#78350f", border: "#f59e0b", tag: "SOLAR" }
        : { bg: "#7f1d1d", border: "#ef4444", tag: "OFFLINE" };

  const html = `
    <div style="
      display:inline-flex;
      align-items:center;
      gap:5px;
      padding:4px 8px;
      border-radius:10px;
      background:${palette.bg};
      border:1.5px solid ${palette.border};
      box-shadow:0 6px 16px rgba(0,0,0,0.5);
      color:#f8fafc;
      font-size:10px;
      font-weight:700;
      white-space:nowrap;
      transform:translate(-50%,-50%);
    ">
      <span style="color:${palette.border};">⚡</span>
      <span>${palette.tag}</span>
      <span style="opacity:0.85;">${depot.availableChargers}/${depot.totalChargers}</span>
    </div>
  `;

  return L.divIcon({
    html,
    className: "leaflet-div-icon",
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createPickupStopDivIcon(name: string): L.DivIcon {
  const html = `
    <div style="
      display:inline-flex;
      align-items:center;
      gap:6px;
      padding:5px 10px;
      border-radius:9999px;
      background:rgba(8,51,68,0.96);
      border:2px solid #22d3ee;
      box-shadow:0 0 0 4px rgba(34,211,238,0.22), 0 8px 20px rgba(0,0,0,0.6);
      color:#ecfeff;
      font-size:11px;
      font-weight:800;
      white-space:nowrap;
      transform:translate(-50%,-120%);
    ">
      <span>📍</span>
      <span>PICKUP: ${name}</span>
    </div>
  `;

  return L.divIcon({
    html,
    className: "leaflet-div-icon",
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export default function TransitMapInner({
  buses = [],
  routes = [],
  chargingDepots = [],
  selectedRouteId = "ALL",
  selectedBusId = null,
  pickupStopHighlight = null,
  onSelectBus,
  center = KARACHI_CENTER,
  zoom = 12,
  className = "h-[460px] w-full rounded-2xl overflow-hidden border border-white/10 bg-slate-900",
}: TransitMapProps) {
  const visibleRoutes =
    selectedRouteId === "ALL"
      ? routes
      : routes.filter((r) => r.id === selectedRouteId);

  const visibleBuses =
    selectedRouteId === "ALL"
      ? buses
      : buses.filter((b) => b.routeId === selectedRouteId);

  const routeMap = new Map<string, TransitRoute>();
  for (const r of routes) routeMap.set(r.id, r);

  const selectedBus = visibleBuses.find((b) => b.id === selectedBusId);
  const focusCenter: [number, number] | undefined = selectedBus
    ? [selectedBus.lat, selectedBus.lng]
    : undefined;

  return (
    <div className={`relative ${className}`}>
      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom={true}
        className="z-0 h-full w-full"
      >
        <MapFocusController center={focusCenter} />
        <MapResizeController />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {visibleRoutes.map((route) => (
          <React.Fragment key={route.id}>
            {route.polyline.length > 1 && (
              <Polyline
                positions={route.polyline.map((p) => [p.lat, p.lng])}
                pathOptions={{
                  color: route.colorHex,
                  weight: 5,
                  opacity: 0.8,
                }}
              />
            )}
            {route.stops.map((stop) => (
              <CircleMarker
                key={stop.id}
                center={[stop.lat, stop.lng]}
                radius={stop.isBreezeTransfer ? 7 : 5}
                pathOptions={{
                  color: stop.isBreezeTransfer ? "#38bdf8" : route.colorHex,
                  fillColor: "#020617",
                  fillOpacity: 1,
                  weight: 2.5,
                }}
              >
                <Popup>
                  <div className="space-y-1 text-xs">
                    <p className="font-bold text-white">{stop.name}</p>
                    {stop.urduName && (
                      <p className="text-slate-300">{stop.urduName}</p>
                    )}
                    <p className="font-mono text-slate-400">
                      {route.code} • {stop.kmFromOrigin} km from origin
                    </p>
                    {stop.isBreezeTransfer && (
                      <p className="font-semibold text-sky-400">
                        BRT Green Line Breeze Card Transfer
                      </p>
                    )}
                  </div>
                </Popup>
              </CircleMarker>
            ))}
          </React.Fragment>
        ))}

        {/* Color-coded traffic warning segments ahead of affected buses */}
        {visibleBuses.map((bus) => {
          if (!bus.trafficAhead || bus.trafficAhead === "clear") return null;
          const route = routeMap.get(bus.routeId);
          if (!route || route.stops.length < 2) return null;
          const nextIdx = (bus.currentStopIndex + 1) % route.stops.length;
          const nextStop = route.stops[nextIdx];
          if (!nextStop) return null;

          const segColor =
            bus.trafficAhead === "heavy_gridlock" ? "#ef4444" : "#f59e0b";

          return (
            <Polyline
              key={`traffic-${bus.id}`}
              positions={[
                [bus.lat, bus.lng],
                [nextStop.lat, nextStop.lng],
              ]}
              pathOptions={{
                color: segColor,
                weight: 8,
                opacity: 0.9,
                dashArray: "8 6",
              }}
            />
          );
        })}

        {pickupStopHighlight && (
          <Marker
            position={[pickupStopHighlight.lat, pickupStopHighlight.lng]}
            icon={createPickupStopDivIcon(pickupStopHighlight.name)}
          >
            <Popup>
              <div className="space-y-1 text-xs">
                <p className="font-bold text-cyan-300">
                  Safar-Guard Pickup Stop
                </p>
                <p className="font-semibold text-white">
                  {pickupStopHighlight.name}
                </p>
              </div>
            </Popup>
          </Marker>
        )}

        {chargingDepots.map((depot) => (
          <Marker
            key={depot.id}
            position={[depot.lat, depot.lng]}
            icon={createDepotDivIcon(depot)}
          >
            <Popup>
              <div className="space-y-1 text-xs">
                <p className="font-bold text-white">{depot.name}</p>
                <p className="text-slate-300">
                  Power:{" "}
                  <span className="font-semibold">{depot.powerSource}</span>
                </p>
                <p className="tabular-nums text-slate-300">
                  Chargers: {depot.availableChargers}/{depot.totalChargers} free
                </p>
                <p className="tabular-nums text-slate-400">
                  Grid: {depot.gridVoltageKv} kV • Solar: {depot.solarReservePct}%
                </p>
              </div>
            </Popup>
          </Marker>
        ))}

        {visibleBuses.map((bus) => (
          <Marker
            key={bus.id}
            position={[bus.lat, bus.lng]}
            icon={createBusDivIcon(bus, bus.id === selectedBusId)}
            eventHandlers={{
              click: () => onSelectBus?.(bus),
            }}
          >
            <Popup>
              <div className="space-y-1 text-xs">
                <p className="font-bold text-white">
                  {bus.fleetNumber} ({bus.routeId})
                </p>
                <p className="tabular-nums text-slate-300">
                  Battery: {bus.batteryPercent}% ({bus.estimatedRangeKm} km) •{" "}
                  {bus.speedKmh} km/h
                </p>
                <p className="tabular-nums text-slate-300">
                  Load: {bus.passengerCount}/{bus.capacity} (
                  {bus.crowdStatus.replace("_", " ")}) • Women seats:{" "}
                  {bus.womenSeatsAvailable ?? 0}/12
                </p>
                <p className="text-slate-300">
                  Traffic:{" "}
                  <span className="font-semibold">
                    {bus.trafficAhead ?? "clear"}
                    {(bus.delayMins ?? 0) > 0 ? ` (+${bus.delayMins}m)` : ""}
                  </span>
                </p>
                <p className="text-emerald-300">
                  Next: {bus.nextStopName} ({bus.etaMinutes} min)
                </p>
                {bus.isHybridFallback && (
                  <p className="font-semibold text-amber-300">
                    Hybrid Fallback Active
                  </p>
                )}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      <div className="pointer-events-none absolute bottom-3 left-3 z-[450] flex max-w-[calc(100%-24px)] flex-wrap gap-2 rounded-xl border border-white/10 bg-slate-950/90 px-2.5 py-1.5 text-[10px] font-medium text-slate-200 backdrop-blur">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          Clear / KE Grid
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-amber-400" />
          Mod +5m / Solar
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-rose-500" />
          Gridlock +12m / Offline
        </span>
      </div>
    </div>
  );
}
