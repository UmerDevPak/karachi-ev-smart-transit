import {
  collection,
  doc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { calculateSmtaFarePkr, getDistanceKm } from "@/lib/haversine";
import {
  BUS_MAX_CAPACITY,
  BUS_WOMEN_SEATS_MAX,
  type BusTelemetry,
  type ChargingDepot,
  type CrowdStatus,
  type DepotPowerSource,
  type GuardianReply,
  type PaymentMethod,
  type RouteId,
  type SharedTrip,
  type SharedTripStatus,
  type TicketRecord,
  type TrafficLevel,
  type TransitRoute,
  type UserProfile,
} from "@/types/transit";

/**
 * Maps exact passenger count (max 60: 40 seated + 20 standing) to CrowdStatus:
 * - < 40  -> "seats_available"
 * - 40-57 -> "standing"
 * - >= 58 -> "full"
 */
export function deriveCrowdStatus(passengerCount: number): CrowdStatus {
  if (passengerCount < 40) return "seats_available";
  if (passengerCount <= 57) return "standing";
  return "full";
}

export const TRAFFIC_DELAY_MINS: Record<TrafficLevel, number> = {
  clear: 0,
  moderate: 5,
  heavy_gridlock: 12,
};

/**
 * Computes Safar-Guard trip proximity status along a route.
 * Preserves `"arrived"` and `"picked_up"` states across simulator loop ticks.
 */
export function computeSharedTripStatus(
  busStopIndex: number,
  busLat: number,
  busLng: number,
  route: TransitRoute | undefined,
  destinationStopIndex: number,
  currentStatus?: SharedTripStatus
): SharedTripStatus {
  if (currentStatus === "picked_up") return "picked_up";
  if (currentStatus === "arrived") return "arrived";

  if (busStopIndex === destinationStopIndex) return "arrived";

  const totalStops = route?.stops.length ?? 0;
  const stopsAway =
    destinationStopIndex >= busStopIndex
      ? destinationStopIndex - busStopIndex
      : totalStops > 0
        ? totalStops - busStopIndex + destinationStopIndex
        : 99;

  const destStop = route?.stops[destinationStopIndex];
  const distKm = destStop
    ? getDistanceKm(busLat, busLng, destStop.lat, destStop.lng)
    : 99;

  if (distKm <= 0.25) return "arrived";
  if (stopsAway <= 2 || distKm < 1.8) return "approaching_pickup";
  return "aboard";
}

export interface StartSharedTripInput {
  bus: BusTelemetry;
  route: TransitRoute;
  passengerName: string;
  guardianName: string;
  boardingStop?: string;
  destinationStopIndex: number;
}

export async function startSharedTrip(
  input: StartSharedTripInput
): Promise<SharedTrip> {
  const tripId = `trip-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 5)}`;
  const nowIso = new Date().toISOString();

  const safeDestIdx = Math.max(
    0,
    Math.min(input.route.stops.length - 1, Math.floor(input.destinationStopIndex))
  );
  const boardingStop =
    input.boardingStop?.trim() ||
    input.route.stops[input.bus.currentStopIndex]?.name ||
    input.bus.nextStopName;
  const destinationStop =
    input.route.stops[safeDestIdx]?.name ?? input.route.destination;

  const status = computeSharedTripStatus(
    input.bus.currentStopIndex,
    input.bus.lat,
    input.bus.lng,
    input.route,
    safeDestIdx
  );

  const trip: SharedTrip = {
    id: tripId,
    busId: input.bus.id,
    routeId: input.route.id,
    passengerName: input.passengerName.trim() || "Ayesha / Student Pass",
    guardianName: input.guardianName.trim() || "Tariq (Father)",
    boardingStop,
    destinationStop,
    destinationStopIndex: safeDestIdx,
    status,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await setDoc(doc(db, "sharedTrips", tripId), trip);
  return trip;
}

export async function updateGuardianReply(
  tripId: string,
  reply: GuardianReply
): Promise<void> {
  await updateDoc(doc(db, "sharedTrips", tripId), {
    guardianReply: reply,
    updatedAt: new Date().toISOString(),
  });
}

export async function markTripPickedUp(tripId: string): Promise<void> {
  await updateDoc(doc(db, "sharedTrips", tripId), {
    status: "picked_up",
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Syncs all active `sharedTrips` for a single bus using a single-field
 * `where("busId", "==", busId)` query (no composite index required).
 */
export async function syncSharedTripsForBusState(
  busId: string,
  stopIndex: number,
  lat: number,
  lng: number,
  route?: TransitRoute
): Promise<void> {
  try {
    const snap = await getDocs(
      query(collection(db, "sharedTrips"), where("busId", "==", busId))
    );
    if (snap.empty) return;

    const nowIso = new Date().toISOString();
    const batch = writeBatch(db);
    let pending = 0;

    for (const d of snap.docs) {
      const trip = d.data() as SharedTrip;
      if (trip.status === "picked_up" || trip.status === "arrived") continue;
      const nextStatus = computeSharedTripStatus(
        stopIndex,
        lat,
        lng,
        route,
        trip.destinationStopIndex,
        trip.status
      );
      if (nextStatus !== trip.status) {
        batch.update(doc(db, "sharedTrips", trip.id), {
          status: nextStatus,
          updatedAt: nowIso,
        });
        pending += 1;
      }
    }

    if (pending > 0) {
      await batch.commit();
    }
  } catch {
    // Non-blocking sync so primary bus/ticket writes always succeed.
  }
}

export interface IssueTicketInput {
  routeId: RouteId;
  busId: string;
  originStopName: string;
  destinationStopName: string;
  distanceKm: number;
  paymentMethod: PaymentMethod;
  breezeCardId?: string;
  isOffPeak?: boolean;
  route?: TransitRoute;
}

export async function issueTicket(
  input: IssueTicketInput
): Promise<TicketRecord> {
  const uid = auth.currentUser?.uid ?? "demo-conductor";
  const ticketId = `tkt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const farePkr = calculateSmtaFarePkr(input.distanceKm);
  const nowIso = new Date().toISOString();

  const record: TicketRecord = {
    id: ticketId,
    routeId: input.routeId,
    busId: input.busId,
    conductorUid: uid,
    originStopName: input.originStopName,
    destinationStopName: input.destinationStopName,
    distanceKm: Math.round(input.distanceKm * 10) / 10,
    farePkr,
    paymentMethod: input.paymentMethod,
    status: input.paymentMethod === "Breeze_Card_Tap" ? "synced" : "issued",
    issuedAt: nowIso,
    ...(input.breezeCardId && input.breezeCardId.trim().length >= 4
      ? { breezeCardId: input.breezeCardId.trim() }
      : {}),
  };

  await setDoc(doc(db, "tickets", ticketId), record);

  // Auto-increment passengerCount & auto-sync crowdStatus on the bus.
  let syncedBusState: { stopIndex: number; lat: number; lng: number } | null =
    null;
  const busRef = doc(db, "buses", input.busId);
  await runTransaction(db, async (tx) => {
    const busSnap = await tx.get(busRef);
    if (!busSnap.exists()) return;
    const bus = busSnap.data() as BusTelemetry;
    const nextCount = Math.min(BUS_MAX_CAPACITY, (bus.passengerCount ?? 0) + 1);
    const nextCrowd = deriveCrowdStatus(nextCount);
    const currentWomen =
      typeof bus.womenSeatsAvailable === "number" ? bus.womenSeatsAvailable : 6;
    const nextWomen =
      nextCount >= 58
        ? 0
        : nextCount % 4 === 0
          ? Math.max(0, currentWomen - 1)
          : currentWomen;

    syncedBusState = {
      stopIndex: bus.currentStopIndex,
      lat: bus.lat,
      lng: bus.lng,
    };

    tx.update(busRef, {
      passengerCount: nextCount,
      crowdStatus: nextCrowd,
      womenSeatsAvailable: nextWomen,
      updatedAt: nowIso,
    });
  });

  // Sync active Safar-Guard trips when QR_Wallet or Breeze_Card_Tap boarding occurs.
  if (
    syncedBusState &&
    (input.paymentMethod === "QR_Wallet" ||
      input.paymentMethod === "Breeze_Card_Tap")
  ) {
    const state: { stopIndex: number; lat: number; lng: number } =
      syncedBusState;
    await syncSharedTripsForBusState(
      input.busId,
      state.stopIndex,
      state.lat,
      state.lng,
      input.route
    );
  }

  // Credit GreenMiles & Weekly Fare Cap perks on the signed-in user's profile.
  if (auth.currentUser) {
    const userRef = doc(db, "users", auth.currentUser.uid);
    try {
      await runTransaction(db, async (tx) => {
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) return;
        const profile = userSnap.data() as UserProfile;
        const nextRides = (profile.weeklyRideCount ?? 0) + 1;
        const pointsEarned = input.isOffPeak ? 25 : 15;
        const nextPoints = (profile.greenPoints ?? 0) + pointsEarned;
        const co2Earned = Math.max(
          0.8,
          Math.round(input.distanceKm * 0.14 * 10) / 10
        );
        const nextCo2 =
          Math.round(((profile.co2SavedKg ?? 0) + co2Earned) * 10) / 10;

        tx.update(userRef, {
          weeklyRideCount: nextRides,
          greenPoints: nextPoints,
          co2SavedKg: nextCo2,
          updatedAt: nowIso,
        });
      });
    } catch {
      // Non-blocking if user profile hasn't synced yet.
    }
  }

  return record;
}

export async function decrementBusPassenger(busId: string): Promise<void> {
  const busRef = doc(db, "buses", busId);
  const nowIso = new Date().toISOString();

  await runTransaction(db, async (tx) => {
    const busSnap = await tx.get(busRef);
    if (!busSnap.exists()) return;
    const bus = busSnap.data() as BusTelemetry;
    const nextCount = Math.max(0, (bus.passengerCount ?? 0) - 1);
    const nextCrowd = deriveCrowdStatus(nextCount);
    const currentWomen =
      typeof bus.womenSeatsAvailable === "number" ? bus.womenSeatsAvailable : 4;
    const nextWomen =
      nextCount < 40
        ? Math.min(BUS_WOMEN_SEATS_MAX, currentWomen + 1)
        : currentWomen;

    tx.update(busRef, {
      passengerCount: nextCount,
      crowdStatus: nextCrowd,
      womenSeatsAvailable: nextWomen,
      updatedAt: nowIso,
    });
  });
}

const CROWD_PASSENGER_ESTIMATE: Record<
  CrowdStatus,
  { count: number; womenSeats: number }
> = {
  seats_available: { count: 22, womenSeats: 8 },
  standing: { count: 48, womenSeats: 2 },
  full: { count: 59, womenSeats: 0 },
};

export async function updateBusCrowdStatus(
  busId: string,
  crowdStatus: CrowdStatus
): Promise<void> {
  const estimate = CROWD_PASSENGER_ESTIMATE[crowdStatus];
  await updateDoc(doc(db, "buses", busId), {
    crowdStatus,
    passengerCount: estimate.count,
    womenSeatsAvailable: estimate.womenSeats,
    updatedAt: new Date().toISOString(),
  });
}

export async function setBusTraffic(
  busId: string,
  trafficAhead: TrafficLevel
): Promise<void> {
  const delayMins = TRAFFIC_DELAY_MINS[trafficAhead];
  const speedKmh =
    trafficAhead === "clear" ? 38 : trafficAhead === "moderate" ? 24 : 11;

  await updateDoc(doc(db, "buses", busId), {
    trafficAhead,
    delayMins,
    speedKmh,
    updatedAt: new Date().toISOString(),
  });
}

export async function reserveChargerAndReroute(
  busId: string,
  depotId: string
): Promise<void> {
  const depotRef = doc(db, "chargingDepots", depotId);
  const busRef = doc(db, "buses", busId);
  const nowIso = new Date().toISOString();

  await runTransaction(db, async (tx) => {
    const depotSnap = await tx.get(depotRef);
    const busSnap = await tx.get(busRef);
    if (!depotSnap.exists() || !busSnap.exists()) {
      throw new Error("Bus or charging depot not found.");
    }

    const depot = depotSnap.data() as ChargingDepot;
    if (depot.powerSource === "Offline" || depot.availableChargers <= 0) {
      throw new Error(`${depot.name} has no available chargers.`);
    }

    tx.update(depotRef, {
      availableChargers: depot.availableChargers - 1,
      updatedAt: nowIso,
    });

    tx.update(busRef, {
      activeStatus: "charging_needed",
      assignedDepotId: depotId,
      nextStopName: `Rerouting -> ${depot.name}`,
      etaMinutes: 6,
      updatedAt: nowIso,
    });
  });
}

export async function setDepotPowerSource(
  depotId: string,
  powerSource: DepotPowerSource
): Promise<void> {
  const gridVoltageKv =
    powerSource === "KE_Grid" ? 11.0 : powerSource === "Solar_Backup" ? 10.8 : 0;
  const activeLoadKw =
    powerSource === "KE_Grid" ? 320 : powerSource === "Solar_Backup" ? 185 : 0;

  await updateDoc(doc(db, "chargingDepots", depotId), {
    powerSource,
    gridVoltageKv,
    activeLoadKw,
    updatedAt: new Date().toISOString(),
  });
}

export async function setBusBattery(
  busId: string,
  batteryPercent: number
): Promise<void> {
  const clamped = Math.max(0, Math.min(100, Math.round(batteryPercent)));
  const estimatedRangeKm = Math.round(clamped * 2);
  const activeStatus = clamped < 25 ? "charging_needed" : "on_route";

  await updateDoc(doc(db, "buses", busId), {
    batteryPercent: clamped,
    estimatedRangeKm,
    activeStatus,
    updatedAt: new Date().toISOString(),
  });
}

export async function toggleHybridFallback(
  busId: string,
  enableFallback: boolean
): Promise<void> {
  await updateDoc(doc(db, "buses", busId), {
    isHybridFallback: enableFallback,
    activeStatus: enableFallback ? "fallback_dispatched" : "on_route",
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Advances active buses smoothly along their assigned TransitRoute stops
 * and updates any active Safar-Guard `sharedTrips` proximity statuses.
 * Designed to run at >= 1500ms intervals per AGENTS.md Blaze throttle guardrails.
 */
export async function stepBusesAlongRoutes(
  buses: BusTelemetry[],
  routes: TransitRoute[]
): Promise<void> {
  if (buses.length === 0 || routes.length === 0) return;

  const routeMap = new Map<string, TransitRoute>();
  for (const r of routes) routeMap.set(r.id, r);

  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);
  const stepped: {
    id: string;
    nextIdx: number;
    lat: number;
    lng: number;
    route: TransitRoute;
  }[] = [];

  for (const bus of buses) {
    if (bus.activeStatus === "maintenance") continue;
    const route = routeMap.get(bus.routeId);
    if (!route || route.stops.length < 2) continue;

    const currentIdx = bus.currentStopIndex % route.stops.length;
    const nextIdx = (currentIdx + 1) % route.stops.length;
    const targetStop = route.stops[nextIdx];
    const upcomingStop = route.stops[(nextIdx + 1) % route.stops.length];

    const nextBattery = Math.max(5, bus.batteryPercent - 1);
    const nextStatus = bus.isHybridFallback
      ? "fallback_dispatched"
      : nextBattery < 25
        ? "charging_needed"
        : "on_route";

    const baseEta = 3 + (nextIdx % 4);
    const delayMins = bus.delayMins ?? 0;

    batch.update(doc(db, "buses", bus.id), {
      lat: targetStop.lat,
      lng: targetStop.lng,
      currentStopIndex: nextIdx,
      nextStopId: upcomingStop.id,
      nextStopName: upcomingStop.name,
      etaMinutes: baseEta + Math.round(delayMins / 2),
      speedKmh:
        bus.trafficAhead === "heavy_gridlock"
          ? 12
          : bus.trafficAhead === "moderate"
            ? 24
            : 28 + ((nextIdx * 5) % 14),
      batteryPercent: nextBattery,
      estimatedRangeKm: nextBattery * 2,
      activeStatus: nextStatus,
      updatedAt: nowIso,
    });

    stepped.push({
      id: bus.id,
      nextIdx,
      lat: targetStop.lat,
      lng: targetStop.lng,
      route,
    });
  }

  if (stepped.length > 0) {
    await batch.commit();
    await Promise.all(
      stepped.map((s) =>
        syncSharedTripsForBusState(s.id, s.nextIdx, s.lat, s.lng, s.route)
      )
    );
  }
}
