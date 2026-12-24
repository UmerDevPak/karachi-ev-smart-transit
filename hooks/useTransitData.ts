"use client";

import { useEffect, useState } from "react";
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { useAuth } from "@/context/AuthContext";
import { db } from "@/lib/firebase";
import { sortRoutes } from "@/lib/lines";
import { SEED_ROUTES, seedIfEmpty } from "@/lib/seedData";
import type {
  BusTelemetry,
  ChargingDepot,
  RoutePoint,
  SharedTrip,
  TicketRecord,
  TransitRoute,
} from "@/types/transit";

interface CollectionState<T> {
  data: T[];
  loading: boolean;
  error: string | null;
}

function isFiniteCoord(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

function finiteNumber(val: unknown, fallback: number): number {
  return typeof val === "number" && Number.isFinite(val) ? val : fallback;
}

function sanitizeBus(raw: Partial<BusTelemetry>): BusTelemetry | null {
  if (!raw || typeof raw.id !== "string" || typeof raw.routeId !== "string") {
    return null;
  }
  if (!isFiniteCoord(raw.lat, raw.lng)) return null;
  const batteryPercent = Math.max(
    0,
    Math.min(100, finiteNumber(raw.batteryPercent, 100))
  );
  return {
    id: raw.id,
    fleetNumber: raw.fleetNumber || raw.id,
    routeId: raw.routeId,
    ...(raw.driverUid ? { driverUid: raw.driverUid } : {}),
    driverName: raw.driverName || "Operator",
    lat: raw.lat as number,
    lng: raw.lng as number,
    headingDeg: finiteNumber(raw.headingDeg, 0),
    speedKmh: finiteNumber(raw.speedKmh, 25),
    batteryPercent,
    estimatedRangeKm: finiteNumber(raw.estimatedRangeKm, batteryPercent * 2),
    crowdStatus:
      raw.crowdStatus === "standing" || raw.crowdStatus === "full"
        ? raw.crowdStatus
        : "seats_available",
    passengerCount: Math.max(0, finiteNumber(raw.passengerCount, 0)),
    capacity: Math.max(1, finiteNumber(raw.capacity, 60)),
    womenSeatsAvailable: Math.max(
      0,
      Math.min(12, finiteNumber(raw.womenSeatsAvailable, 6))
    ),
    trafficAhead:
      raw.trafficAhead === "moderate" || raw.trafficAhead === "heavy_gridlock"
        ? raw.trafficAhead
        : "clear",
    delayMins: Math.max(0, finiteNumber(raw.delayMins, 0)),
    direction: raw.direction === -1 ? -1 : 1,
    currentStopIndex: Math.max(
      0,
      Math.trunc(finiteNumber(raw.currentStopIndex, 0))
    ),
    nextStopId: raw.nextStopId || "",
    nextStopName: raw.nextStopName || "Next stop",
    etaMinutes: Math.max(0, finiteNumber(raw.etaMinutes, 5)),
    activeStatus:
      raw.activeStatus === "charging_needed" ||
      raw.activeStatus === "fallback_dispatched" ||
      raw.activeStatus === "maintenance"
        ? raw.activeStatus
        : "on_route",
    isHybridFallback: Boolean(raw.isHybridFallback),
    assignedDepotId: raw.assignedDepotId ?? null,
    acEnabled: raw.acEnabled !== false,
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

function sanitizePolyline(
  raw: unknown,
  fallback: RoutePoint[]
): RoutePoint[] {
  if (!Array.isArray(raw)) return fallback;
  const pts: RoutePoint[] = [];
  for (const item of raw) {
    if (Array.isArray(item) && isFiniteCoord(item[0], item[1])) {
      pts.push({ lat: item[0] as number, lng: item[1] as number });
    } else if (
      item &&
      typeof item === "object" &&
      isFiniteCoord(
        (item as { lat?: unknown }).lat,
        (item as { lng?: unknown }).lng
      )
    ) {
      pts.push({
        lat: (item as { lat: number }).lat,
        lng: (item as { lng: number }).lng,
      });
    }
  }
  return pts.length >= 2 ? pts : fallback;
}

function sanitizeDepot(raw: Partial<ChargingDepot>): ChargingDepot | null {
  if (!raw || typeof raw.id !== "string" || !isFiniteCoord(raw.lat, raw.lng)) {
    return null;
  }
  const totalChargers = Math.max(1, finiteNumber(raw.totalChargers, 4));
  const availableChargers = Math.max(
    0,
    Math.min(totalChargers, finiteNumber(raw.availableChargers, 0))
  );
  return {
    id: raw.id,
    name: raw.name || raw.id,
    lat: raw.lat as number,
    lng: raw.lng as number,
    totalChargers,
    availableChargers,
    powerSource:
      raw.powerSource === "Solar_Backup" || raw.powerSource === "Offline"
        ? raw.powerSource
        : "KE_Grid",
    gridVoltageKv: Math.max(0, finiteNumber(raw.gridVoltageKv, 11.0)),
    solarReservePct: Math.max(
      0,
      Math.min(100, finiteNumber(raw.solarReservePct, 80))
    ),
    activeLoadKw: Math.max(0, finiteNumber(raw.activeLoadKw, 200)),
    ...(raw.loadSheddingWindow
      ? { loadSheddingWindow: raw.loadSheddingWindow }
      : {}),
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

export function useBuses(): CollectionState<BusTelemetry> {
  const { firebaseUser } = useAuth();
  const [data, setData] = useState<BusTelemetry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [seedError, setSeedError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    if (firebaseUser) {
      void seedIfEmpty().catch((err) => {
        if (active) {
          setSeedError(err instanceof Error ? err.message : "Seed error");
        }
      });
    }

    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = onSnapshot(
        collection(db, "buses"),
        (snapshot) => {
          if (!active) return;
          const rows = snapshot.docs
            .map((d) => sanitizeBus(d.data() as Partial<BusTelemetry>))
            .filter((b): b is BusTelemetry => b !== null)
            .sort((a, b) => a.id.localeCompare(b.id));
          setData(rows);
          setLoading(false);
          setError(null);
        },
        (err) => {
          if (!active) return;
          setError(err.message);
          setLoading(false);
        }
      );
    } catch (err) {
      queueMicrotask(() => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to subscribe to buses"
        );
        setLoading(false);
      });
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [firebaseUser]);

  return { data, loading, error: error ?? seedError };
}

/**
 * Lines and stops are published reference data, so a line the database does not
 * have yet still shows. Stored fields win, except colours and interchanges.
 */
function withKnownLines(rows: TransitRoute[]): TransitRoute[] {
  const known = SEED_ROUTES.map((seed): TransitRoute => {
    const stored = rows.find((r) => r.id === seed.id);
    if (!stored) return seed;

    const validStoredStops = Array.isArray(stored.stops)
      ? stored.stops.filter((s) => s && isFiniteCoord(s.lat, s.lng))
      : [];
    const baseStops =
      validStoredStops.length > 1 ? validStoredStops : seed.stops;

    return {
      ...seed,
      ...stored,
      colorHex: seed.colorHex,
      lineColor: seed.lineColor,
      badgeBg: seed.badgeBg,
      polyline: sanitizePolyline(stored.polyline, seed.polyline),
      stops: baseStops.map((stop) => {
        const interchangeWith = seed.stops.find(
          (s) => s.id === stop.id
        )?.interchangeWith;
        return interchangeWith ? { ...stop, interchangeWith } : { ...stop };
      }),
    };
  });
  const others = rows
    .filter((r) => r && !SEED_ROUTES.some((s) => s.id === r.id))
    .map((r) => ({
      ...r,
      stops: Array.isArray(r.stops)
        ? r.stops.filter((s) => s && isFiniteCoord(s.lat, s.lng))
        : [],
      polyline: sanitizePolyline(r.polyline, []),
    }))
    .filter((r) => r.stops.length > 1);
  return sortRoutes([...known, ...others]);
}

export function useRoutes(): CollectionState<TransitRoute> {
  const { firebaseUser } = useAuth();
  const [data, setData] = useState<TransitRoute[]>(SEED_ROUTES);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [seedError, setSeedError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    if (firebaseUser) {
      void seedIfEmpty().catch((err) => {
        if (active) {
          setSeedError(err instanceof Error ? err.message : "Seed error");
        }
      });
    }

    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = onSnapshot(
        collection(db, "routes"),
        (snapshot) => {
          if (!active) return;
          const rows = withKnownLines(
            snapshot.docs.map((d) => d.data() as TransitRoute)
          );
          setData(rows);
          setLoading(false);
          setError(null);
        },
        (err) => {
          if (!active) return;
          setError(err.message);
          setLoading(false);
        }
      );
    } catch (err) {
      queueMicrotask(() => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to subscribe to routes"
        );
        setLoading(false);
      });
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [firebaseUser]);

  return { data, loading, error: error ?? seedError };
}

export function useDepots(): CollectionState<ChargingDepot> {
  const { firebaseUser } = useAuth();
  const [data, setData] = useState<ChargingDepot[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [seedError, setSeedError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    if (firebaseUser) {
      void seedIfEmpty().catch((err) => {
        if (active) {
          setSeedError(err instanceof Error ? err.message : "Seed error");
        }
      });
    }

    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = onSnapshot(
        collection(db, "chargingDepots"),
        (snapshot) => {
          if (!active) return;
          const rows = snapshot.docs
            .map((d) => sanitizeDepot(d.data() as Partial<ChargingDepot>))
            .filter((d): d is ChargingDepot => d !== null)
            .sort((a, b) => a.id.localeCompare(b.id));
          setData(rows);
          setLoading(false);
          setError(null);
        },
        (err) => {
          if (!active) return;
          setError(err.message);
          setLoading(false);
        }
      );
    } catch (err) {
      queueMicrotask(() => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to subscribe to depots"
        );
        setLoading(false);
      });
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [firebaseUser]);

  return { data, loading, error: error ?? seedError };
}

export function useTickets(maxItems = 25): CollectionState<TicketRecord> {
  const { firebaseUser, loading: authLoading } = useAuth();
  const activeKey = firebaseUser ? `${firebaseUser.uid}:${maxItems}` : null;
  const [snapshot, setSnapshot] = useState<{
    key: string;
    data: TicketRecord[];
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!activeKey) return;
    let active = true;

    let unsubscribe: (() => void) | undefined;
    try {
      const q = query(
        collection(db, "tickets"),
        orderBy("issuedAt", "desc"),
        limit(maxItems)
      );

      unsubscribe = onSnapshot(
        q,
        (snap) => {
          if (!active) return;
          setSnapshot({
            key: activeKey,
            data: snap.docs.map((d) => d.data() as TicketRecord),
            error: null,
          });
        },
        (err) => {
          if (!active) return;
          setSnapshot({
            key: activeKey,
            data: [],
            error: err.message,
          });
        }
      );
    } catch (err) {
      queueMicrotask(() => {
        if (!active) return;
        setSnapshot({
          key: activeKey,
          data: [],
          error:
            err instanceof Error
              ? err.message
              : "Failed to subscribe to tickets",
        });
      });
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [activeKey, maxItems]);

  const matched = activeKey && snapshot?.key === activeKey ? snapshot : null;
  return {
    data: matched ? matched.data : [],
    loading: authLoading || (Boolean(activeKey) && !matched),
    error: matched ? matched.error : null,
  };
}

export function useSharedTrip(tripId: string | null): {
  trip: SharedTrip | null;
  loading: boolean;
  error: string | null;
} {
  const [snapshot, setSnapshot] = useState<{
    tripId: string;
    trip: SharedTrip | null;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!tripId) return;
    let active = true;

    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = onSnapshot(
        doc(db, "sharedTrips", tripId),
        (snap) => {
          if (!active) return;
          setSnapshot({
            tripId,
            trip: snap.exists() ? (snap.data() as SharedTrip) : null,
            error: null,
          });
        },
        (err) => {
          if (!active) return;
          setSnapshot({
            tripId,
            trip: null,
            error: err.message,
          });
        }
      );
    } catch (err) {
      queueMicrotask(() => {
        if (!active) return;
        setSnapshot({
          tripId,
          trip: null,
          error:
            err instanceof Error
              ? err.message
              : "Failed to subscribe to shared trip",
        });
      });
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [tripId]);

  const matched = tripId && snapshot?.tripId === tripId ? snapshot : null;
  return {
    trip: matched ? matched.trip : null,
    loading: Boolean(tripId) && !matched,
    error: matched ? matched.error : null,
  };
}

export function useBusSharedTrips(busId?: string): {
  data: SharedTrip[];
  loading: boolean;
} {
  const [snapshot, setSnapshot] = useState<{
    busId: string;
    data: SharedTrip[];
  } | null>(null);

  useEffect(() => {
    if (!busId) return;
    let active = true;

    let unsubscribe: (() => void) | undefined;
    try {
      const q = query(
        collection(db, "sharedTrips"),
        where("busId", "==", busId)
      );

      unsubscribe = onSnapshot(
        q,
        (snap) => {
          if (!active) return;
          const rows = snap.docs
            .map((d) => d.data() as SharedTrip)
            .sort((a, b) =>
              (b.updatedAt || "").localeCompare(a.updatedAt || "")
            );
          setSnapshot({ busId, data: rows });
        },
        () => {
          if (!active) return;
          setSnapshot({ busId, data: [] });
        }
      );
    } catch {
      queueMicrotask(() => {
        if (!active) return;
        setSnapshot({ busId, data: [] });
      });
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [busId]);

  const matched = busId && snapshot?.busId === busId ? snapshot : null;
  return {
    data: matched ? matched.data : [],
    loading: Boolean(busId) && !matched,
  };
}

/** Follows one ticket so a rider sees the conductor's check the moment it lands. */
export function useTicket(ticketId: string | null): TicketRecord | null {
  const { firebaseUser } = useAuth();
  const [ticket, setTicket] = useState<TicketRecord | null>(null);

  useEffect(() => {
    if (!ticketId || !firebaseUser) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = onSnapshot(
        doc(db, "tickets", ticketId),
        (snap) => {
          if (!active) return;
          setTicket(snap.exists() ? (snap.data() as TicketRecord) : null);
        },
        () => {
          if (!active) return;
          setTicket(null);
        }
      );
    } catch {
      // Non-blocking fallback when ticket subscription fails.
    }
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [ticketId, firebaseUser]);

  return ticket?.id === ticketId ? ticket : null;
}
