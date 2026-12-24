"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import React, { useEffect, useMemo } from "react";
import {
  AttributionControl,
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import { busHeadsign, getLine } from "@/lib/lines";
import type {
  BusTelemetry,
  ChargingDepot,
  JourneyPlan,
  RouteId,
  RouteStop,
  TransitRoute,
  UserLocation,
} from "@/types/transit";

export interface TransitMapProps {
  buses?: BusTelemetry[];
  routes?: TransitRoute[];
  chargingDepots?: ChargingDepot[];
  selectedRouteId?: RouteId | "ALL";
  selectedBusId?: string | null;
  pickupStopHighlight?: { lat: number; lng: number; name: string } | null;
  userLocation?: UserLocation | null;
  /** Highlights this trip and dims every other line. */
  journey?: JourneyPlan | null;
  onSelectBus?: (bus: BusTelemetry) => void;
  center?: [number, number];
  zoom?: number;
  className?: string;
}

const KARACHI_CENTER: [number, number] = [24.905, 67.105];

// CARTO stamps "API key required" on dark_all tiles fetched without a key.
const CARTO_KEY = process.env.NEXT_PUBLIC_CARTO_BASEMAP_KEY;
const OSM_CREDIT =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

/** Names come from the database, so they must not be able to inject markup. */
function escapeHtml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ] as string
  );
}

function pointIcon(html: string, className = ""): L.DivIcon {
  return L.divIcon({
    html,
    className: `leaflet-div-icon ${className}`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function isValidLatLng(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

function FollowSelectedBus({ lat, lng }: { lat?: number; lng?: number }) {
  const map = useMap();
  useEffect(() => {
    if (!isValidLatLng(lat, lng)) return;
    try {
      map.panTo([lat as number, lng as number], { animate: true, duration: 0.8 });
    } catch {
      // Ignore pan errors if container is mid-transition.
    }
  }, [lat, lng, map]);
  return null;
}

/** Frames the whole trip, or the rider's position before a trip is chosen. */
function FrameTrip({
  journey,
  userLocation,
}: {
  journey: JourneyPlan | null;
  userLocation: UserLocation | null;
}) {
  const map = useMap();
  const points = useMemo<[number, number][]>(() => {
    if (!userLocation || !isValidLatLng(userLocation.lat, userLocation.lng)) {
      return [];
    }
    const here: [number, number] = [userLocation.lat, userLocation.lng];
    if (!journey) return [here];
    return [
      here,
      ...(journey.legs ?? []).flatMap((leg) =>
        (leg.stops ?? [])
          .filter((s) => isValidLatLng(s.lat, s.lng))
          .map((s): [number, number] => [s.lat, s.lng])
      ),
    ];
  }, [journey, userLocation]);
  // Live bus updates rebuild the plan, so compare by value before moving the map.
  const key = JSON.stringify(points);

  useEffect(() => {
    const target = JSON.parse(key) as [number, number][];
    if (target.length === 0) return;
    try {
      if (target.length === 1) map.flyTo(target[0], 14, { duration: 0.8 });
      else
        map.flyToBounds(L.latLngBounds(target), {
          padding: [44, 44],
          duration: 0.9,
        });
    } catch {
      // Ignore bounds/fly errors if container is hidden or resizing.
    }
  }, [key, map]);
  return null;
}

function MapHousekeeping() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    const safeInvalidate = () => {
      try {
        map.invalidateSize();
      } catch {
        // Ignore invalidate errors during unmount/hide.
      }
    };
    const initialTimer = window.setTimeout(safeInvalidate, 100);

    let rafId: number | null = null;
    const observer = new ResizeObserver(() => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(safeInvalidate);
    });
    observer.observe(container);

    let zoomTimer: number | undefined;
    const onZoomStart = () => {
      window.clearTimeout(zoomTimer);
      container.classList.add("map-zooming");
    };
    const onZoomEnd = () => {
      window.clearTimeout(zoomTimer);
      zoomTimer = window.setTimeout(
        () => container.classList.remove("map-zooming"),
        80
      );
    };
    map.on("zoomstart", onZoomStart);
    map.on("zoomend", onZoomEnd);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearTimeout(zoomTimer);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      observer.disconnect();
      map.off("zoomstart", onZoomStart);
      map.off("zoomend", onZoomEnd);
    };
  }, [map]);
  return null;
}

/** Keeps its icon until the visible text changes, so the marker can glide. */
function BusMarker({
  bus,
  route,
  selected,
  dimmed,
  onSelect,
}: {
  bus: BusTelemetry;
  route?: TransitRoute;
  selected: boolean;
  dimmed: boolean;
  onSelect?: (bus: BusTelemetry) => void;
}) {
  const { routeId, batteryPercent, isHybridFallback } = bus;
  const delay = bus.trafficAhead === "clear" ? 0 : (bus.delayMins ?? 0);
  const icon = useMemo(() => {
    const line = getLine(routeId);
    const low = batteryPercent < 25;
    return pointIcon(
      `<div class="led-board" style="display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:9999px;transform:translate(-50%,-50%);white-space:nowrap;font:700 11px var(--font-jetbrains-mono),monospace;color:${line.lineColor};background-color:${line.badgeBg};border:${selected ? "2.5px solid #fff" : `1.5px solid ${line.lineColor}`};box-shadow:0 0 14px ${line.lineColor}66">
        <span>${escapeHtml(routeId)} • <span style="color:${low ? "#fca5a5" : "#f1f5fb"}">${Number(batteryPercent)}%</span></span>
        ${delay > 0 ? `<span style="color:#fbbf24">+${Number(delay)}m</span>` : ""}
        ${isHybridFallback ? '<span style="color:#fbbf24">HYB</span>' : ""}
      </div>`,
      "bus-marker"
    );
  }, [routeId, batteryPercent, isHybridFallback, delay, selected]);

  return (
    <Marker
      position={[bus.lat, bus.lng]}
      icon={icon}
      opacity={dimmed ? 0.3 : 1}
      zIndexOffset={selected ? 1000 : 500}
      eventHandlers={{ click: () => onSelect?.(bus) }}
    >
      <Popup>
        <div className="space-y-1 text-xs">
          <p className="text-sm font-bold">
            {bus.fleetNumber} to {busHeadsign(bus, route)}
          </p>
          <p>
            Next: {bus.nextStopName}, {bus.etaMinutes} min
          </p>
          <p className="text-muted">
            {bus.passengerCount}/{bus.capacity} on board, women&rsquo;s seats{" "}
            {bus.womenSeatsAvailable ?? 0}
          </p>
          <p className="text-muted">
            Battery {bus.batteryPercent}%, {bus.speedKmh} km/h
          </p>
        </div>
      </Popup>
    </Marker>
  );
}

function depotIcon(depot: ChargingDepot): L.DivIcon {
  const [color, tag] =
    depot.powerSource === "KE_Grid"
      ? ["#34d399", "KE"]
      : depot.powerSource === "Solar_Backup"
        ? ["#fbbf24", "SOLAR"]
        : ["#f87171", "NO POWER"];
  return pointIcon(
    `<div style="display:inline-flex;gap:4px;padding:2px 6px;border-radius:5px;transform:translate(-50%,-50%);white-space:nowrap;font:600 10px var(--font-jetbrains-mono),monospace;color:${color};background:rgba(12,19,34,.92);border:1px solid ${color}55">⚡ ${tag} ${Number(depot.availableChargers)}/${Number(depot.totalChargers)}</div>`
  );
}

const ringIcon = (active: boolean) =>
  pointIcon(
    `<div class="map-ring ${active ? "map-ring--active" : ""}" style="color:${active ? "#fbbf24" : "#ffffff"}"></div>`
  );
const HUB_ICON = ringIcon(false);
const TRANSFER_ICON = ringIcon(true);
const GPS_ICON = pointIcon('<div class="gps-dot"></div>');

function GlowLine({
  points,
  color,
  dimmed = false,
  strong = false,
}: {
  points: [number, number][];
  color: string;
  dimmed?: boolean;
  strong?: boolean;
}) {
  if (points.length < 2) return null;
  return (
    <>
      {!dimmed && (
        <Polyline
          positions={points}
          pathOptions={{
            color,
            weight: strong ? 18 : 12,
            opacity: strong ? 0.35 : 0.18,
          }}
          interactive={false}
        />
      )}
      <Polyline
        positions={points}
        pathOptions={{
          color,
          weight: strong ? 6 : 4,
          opacity: dimmed ? 0.18 : 0.95,
        }}
        interactive={false}
      />
    </>
  );
}

export default function TransitMapInner({
  buses = [],
  routes = [],
  chargingDepots = [],
  selectedRouteId = "ALL",
  selectedBusId = null,
  pickupStopHighlight = null,
  userLocation = null,
  journey = null,
  onSelectBus,
  center = KARACHI_CENTER,
  zoom = 12,
  className = "h-[460px] w-full rounded-xl overflow-hidden border border-line bg-inset",
}: TransitMapProps) {
  // A planned trip can use any line, so it overrides the line filter.
  const showAll = selectedRouteId === "ALL" || journey !== null;
  const visibleRoutes = showAll
    ? routes
    : routes.filter((r) => r.id === selectedRouteId);
  const visibleBuses = showAll
    ? buses
    : buses.filter((b) => b.routeId === selectedRouteId);
  const journeyLines = new Set(journey?.legs.map((l) => l.routeId));
  const isDimmed = (id: RouteId) => journey !== null && !journeyLines.has(id);

  const hubs = new Map<string, { stop: RouteStop; lines: RouteId[] }>();
  for (const route of visibleRoutes) {
    for (const stop of route.stops) {
      if (!stop.interchangeWith?.length || hubs.has(stop.name)) continue;
      hubs.set(stop.name, { stop, lines: [route.id, ...stop.interchangeWith] });
    }
  }

  const selectedBus = visibleBuses.find((b) => b.id === selectedBusId);
  const boarding = journey?.walkToStop.boardingStop;
  const transfer = journey?.transfer;

  const pickupIcon = useMemo(
    () =>
      pickupStopHighlight &&
      pointIcon(
        `<div style="padding:5px 10px;border-radius:9999px;transform:translate(-50%,-150%);white-space:nowrap;font-weight:700;font-size:11px;color:#06090f;background:#a78bfa">Pickup: ${escapeHtml(pickupStopHighlight.name)}</div>`
      ),
    [pickupStopHighlight]
  );

  return (
    <div className={`relative ${className}`}>
      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom={false}
        attributionControl={false}
        className="z-0 h-full w-full"
      >
        <FollowSelectedBus lat={selectedBus?.lat} lng={selectedBus?.lng} />
        <FrameTrip journey={journey} userLocation={userLocation} />
        <MapHousekeeping />
        {/* Bottom left, clear of the assistant button. */}
        <AttributionControl position="bottomleft" />
        {CARTO_KEY ? (
          <TileLayer
            attribution={`${OSM_CREDIT} &copy; <a href="https://carto.com/attributions">CARTO</a>`}
            url={`https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(CARTO_KEY)}`}
          />
        ) : (
          <TileLayer
            attribution={OSM_CREDIT}
            className="tiles-darkened"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
        )}

        {visibleRoutes.map((route) => {
          const color = getLine(route.id).lineColor;
          const polylinePts: [number, number][] = (route.polyline ?? [])
            .map((p): [number, number] =>
              Array.isArray(p)
                ? [Number(p[0]), Number(p[1])]
                : [Number(p?.lat), Number(p?.lng)]
            )
            .filter(([lat, lng]) => isValidLatLng(lat, lng));
          const validStops = (route.stops ?? []).filter((s) =>
            isValidLatLng(s.lat, s.lng)
          );
          return (
            <React.Fragment key={route.id}>
              <GlowLine
                points={polylinePts}
                color={color}
                dimmed={journey !== null}
              />
              {validStops.map((stop) => (
                <CircleMarker
                  key={stop.id}
                  center={[stop.lat, stop.lng]}
                  radius={5}
                  pathOptions={{
                    color,
                    fillColor: "#06090f",
                    fillOpacity: 1,
                    weight: 2.5,
                    opacity: journey ? 0.35 : 1,
                  }}
                >
                  <Popup>
                    <div className="space-y-1 text-xs">
                      <p className="text-sm font-bold">{stop.name}</p>
                      {stop.urduName && (
                        <p lang="ur" dir="rtl" className="font-urdu leading-8">
                          {stop.urduName}
                        </p>
                      )}
                      <p className="text-muted">
                        {route.code}, {stop.kmFromOrigin} km from {route.origin}
                      </p>
                    </div>
                  </Popup>
                </CircleMarker>
              ))}
            </React.Fragment>
          );
        })}

        {journey?.legs.map((leg) => {
          const legStops = (leg.stops ?? []).filter((s) =>
            isValidLatLng(s.lat, s.lng)
          );
          return (
            <React.Fragment key={`${leg.routeId}-${leg.boardStop.id}`}>
              <GlowLine
                points={legStops.map((s) => [s.lat, s.lng])}
                color={leg.lineColor}
                strong
              />
              {legStops.map((s) => (
                <CircleMarker
                  key={s.id}
                  center={[s.lat, s.lng]}
                  radius={5}
                  interactive={false}
                  pathOptions={{
                    color: "#ffffff",
                    fillColor: leg.lineColor,
                    fillOpacity: 1,
                    weight: 2,
                  }}
                />
              ))}
            </React.Fragment>
          );
        })}

        {userLocation &&
          boarding &&
          isValidLatLng(userLocation.lat, userLocation.lng) &&
          isValidLatLng(boarding.lat, boarding.lng) && (
            <Polyline
              positions={[
                [userLocation.lat, userLocation.lng],
                [boarding.lat, boarding.lng],
              ]}
              pathOptions={{ color: "#60a5fa", weight: 4, dashArray: "2 9" }}
            />
          )}
        {transfer &&
          transfer.walkMeters > 0 &&
          isValidLatLng(transfer.fromStop.lat, transfer.fromStop.lng) &&
          isValidLatLng(transfer.toStop.lat, transfer.toStop.lng) && (
            <Polyline
              positions={[
                [transfer.fromStop.lat, transfer.fromStop.lng],
                [transfer.toStop.lat, transfer.toStop.lng],
              ]}
              pathOptions={{ color: "#fbbf24", weight: 4, dashArray: "2 9" }}
            />
          )}

        {/* The stretch of road ahead of a delayed bus */}
        {visibleBuses.map((bus) => {
          if (!bus.trafficAhead || bus.trafficAhead === "clear") return null;
          if (isDimmed(bus.routeId)) return null;
          if (!isValidLatLng(bus.lat, bus.lng)) return null;
          const next = routes
            .find((r) => r.id === bus.routeId)
            ?.stops.find((s) => s.id === bus.nextStopId);
          if (!next || !isValidLatLng(next.lat, next.lng)) return null;
          return (
            <Polyline
              key={`traffic-${bus.id}`}
              positions={[
                [bus.lat, bus.lng],
                [next.lat, next.lng],
              ]}
              pathOptions={{
                color:
                  bus.trafficAhead === "heavy_gridlock" ? "#f87171" : "#fbbf24",
                weight: 8,
                opacity: 0.8,
                dashArray: "8 8",
              }}
            />
          );
        })}

        {[...hubs.values()].map(({ stop, lines }) => {
          if (!isValidLatLng(stop.lat, stop.lng)) return null;
          if (journey && transfer?.fromStop.name !== stop.name) return null;
          return (
            <Marker
              key={stop.name}
              position={[stop.lat, stop.lng]}
              icon={journey ? TRANSFER_ICON : HUB_ICON}
              title={`${stop.name} interchange`}
            >
              <Popup>
                <div className="space-y-1 text-xs">
                  <p className="text-sm font-bold">{stop.name}</p>
                  <p className="text-muted">Change here for {lines.join(", ")}</p>
                </div>
              </Popup>
            </Marker>
          );
        })}
        {transfer &&
          !hubs.has(transfer.fromStop.name) &&
          isValidLatLng(transfer.fromStop.lat, transfer.fromStop.lng) && (
            <Marker
              position={[transfer.fromStop.lat, transfer.fromStop.lng]}
              icon={TRANSFER_ICON}
              title={`Change at ${transfer.fromStop.name}`}
            />
          )}

        {pickupStopHighlight &&
          pickupIcon &&
          isValidLatLng(pickupStopHighlight.lat, pickupStopHighlight.lng) && (
            <Marker
              position={[pickupStopHighlight.lat, pickupStopHighlight.lng]}
              icon={pickupIcon}
            />
          )}

        {!journey &&
          chargingDepots
            .filter((depot) => isValidLatLng(depot.lat, depot.lng))
            .map((depot) => (
              <Marker
                key={depot.id}
                position={[depot.lat, depot.lng]}
                icon={depotIcon(depot)}
              >
                <Popup>
                  <div className="space-y-1 text-xs">
                    <p className="text-sm font-bold">{depot.name}</p>
                    <p className="text-muted">
                      {depot.availableChargers} of {depot.totalChargers} chargers
                      free, solar {depot.solarReservePct}%
                    </p>
                  </div>
                </Popup>
              </Marker>
            ))}

        {userLocation && isValidLatLng(userLocation.lat, userLocation.lng) && (
          <Marker
            position={[userLocation.lat, userLocation.lng]}
            icon={GPS_ICON}
            title={userLocation.label}
            zIndexOffset={900}
          />
        )}

        {visibleBuses
          .filter((bus) => isValidLatLng(bus.lat, bus.lng))
          .map((bus) => (
            <BusMarker
              key={bus.id}
              bus={bus}
              route={routes.find((r) => r.id === bus.routeId)}
              selected={bus.id === selectedBusId}
              dimmed={isDimmed(bus.routeId)}
              onSelect={onSelectBus}
            />
          ))}
      </MapContainer>
    </div>
  );
}
