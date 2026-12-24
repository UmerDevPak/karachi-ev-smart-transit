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
  SharedTrip,
  TicketRecord,
  TransitRoute,
} from "@/types/transit";

interface CollectionState<T> {
  data: T[];
  loading: boolean;
  error: string | null;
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

    const unsubscribe = onSnapshot(
      collection(db, "buses"),
      (snapshot) => {
        if (!active) return;
        const rows = snapshot.docs
          .map((d) => d.data() as BusTelemetry)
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

    return () => {
      active = false;
      unsubscribe();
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
    return {
      ...seed,
      ...stored,
      colorHex: seed.colorHex,
      lineColor: seed.lineColor,
      badgeBg: seed.badgeBg,
      stops: stored.stops.map((stop) => ({
        ...stop,
        interchangeWith: seed.stops.find((s) => s.id === stop.id)
          ?.interchangeWith,
      })),
    };
  });
  const others = rows.filter((r) => !SEED_ROUTES.some((s) => s.id === r.id));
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

    const unsubscribe = onSnapshot(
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

    return () => {
      active = false;
      unsubscribe();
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

    const unsubscribe = onSnapshot(
      collection(db, "chargingDepots"),
      (snapshot) => {
        if (!active) return;
        const rows = snapshot.docs
          .map((d) => d.data() as ChargingDepot)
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

    return () => {
      active = false;
      unsubscribe();
    };
  }, [firebaseUser]);

  return { data, loading, error: error ?? seedError };
}

export function useTickets(maxItems = 25): CollectionState<TicketRecord> {
  const { firebaseUser } = useAuth();
  const [data, setData] = useState<TicketRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseUser) return;
    let active = true;

    const q = query(
      collection(db, "tickets"),
      orderBy("issuedAt", "desc"),
      limit(maxItems)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        if (!active) return;
        setData(snapshot.docs.map((d) => d.data() as TicketRecord));
        setLoading(false);
        setError(null);
      },
      (err) => {
        if (!active) return;
        setError(err.message);
        setLoading(false);
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [firebaseUser, maxItems]);

  return { data, loading, error };
}

export function useSharedTrip(tripId: string | null): {
  trip: SharedTrip | null;
  loading: boolean;
  error: string | null;
} {
  const [trip, setTrip] = useState<SharedTrip | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(tripId));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tripId) {
      setTrip(null);
      setLoading(false);
      setError(null);
      return;
    }

    let active = true;
    setLoading(true);

    const unsubscribe = onSnapshot(
      doc(db, "sharedTrips", tripId),
      (snap) => {
        if (!active) return;
        setTrip(snap.exists() ? (snap.data() as SharedTrip) : null);
        setLoading(false);
        setError(null);
      },
      (err) => {
        if (!active) return;
        setError(err.message);
        setLoading(false);
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [tripId]);

  return { trip, loading, error };
}

export function useBusSharedTrips(busId?: string): {
  data: SharedTrip[];
  loading: boolean;
} {
  const [data, setData] = useState<SharedTrip[]>([]);
  const [loading, setLoading] = useState<boolean>(Boolean(busId));

  useEffect(() => {
    if (!busId) {
      setData([]);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);

    const q = query(
      collection(db, "sharedTrips"),
      where("busId", "==", busId)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        if (!active) return;
        const rows = snapshot.docs
          .map((d) => d.data() as SharedTrip)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        setData(rows);
        setLoading(false);
      },
      () => {
        if (!active) return;
        setLoading(false);
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [busId]);

  return { data, loading };
}

/** Follows one ticket so a rider sees the conductor's check the moment it lands. */
export function useTicket(ticketId: string | null): TicketRecord | null {
  const { firebaseUser } = useAuth();
  const [ticket, setTicket] = useState<TicketRecord | null>(null);

  useEffect(() => {
    if (!ticketId || !firebaseUser) return;
    return onSnapshot(
      doc(db, "tickets", ticketId),
      (snap) => {
        setTicket(snap.exists() ? (snap.data() as TicketRecord) : null);
      },
      () => setTicket(null)
    );
  }, [ticketId, firebaseUser]);

  return ticket?.id === ticketId ? ticket : null;
}
