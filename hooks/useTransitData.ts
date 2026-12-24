"use client";

import { useEffect, useState } from "react";
import {
  collection,
  onSnapshot,
  orderBy,
  query,
  limit,
} from "firebase/firestore";
import { useAuth } from "@/context/AuthContext";
import { db } from "@/lib/firebase";
import { seedIfEmpty } from "@/lib/seedData";
import type {
  BusTelemetry,
  ChargingDepot,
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

  useEffect(() => {
    if (!firebaseUser) return;
    let active = true;

    void seedIfEmpty().catch((err) => {
      if (active) {
        setError(err instanceof Error ? err.message : "Seed error");
      }
    });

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

  return { data, loading, error };
}

export function useRoutes(): CollectionState<TransitRoute> {
  const { firebaseUser } = useAuth();
  const [data, setData] = useState<TransitRoute[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseUser) return;
    let active = true;

    void seedIfEmpty().catch((err) => {
      if (active) {
        setError(err instanceof Error ? err.message : "Seed error");
      }
    });

    const unsubscribe = onSnapshot(
      collection(db, "routes"),
      (snapshot) => {
        if (!active) return;
        const rows = snapshot.docs
          .map((d) => d.data() as TransitRoute)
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

  return { data, loading, error };
}

export function useDepots(): CollectionState<ChargingDepot> {
  const { firebaseUser } = useAuth();
  const [data, setData] = useState<ChargingDepot[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseUser) return;
    let active = true;

    void seedIfEmpty().catch((err) => {
      if (active) {
        setError(err instanceof Error ? err.message : "Seed error");
      }
    });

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

  return { data, loading, error };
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
