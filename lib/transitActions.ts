import { signInAnonymously } from "firebase/auth";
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
import { applyConcession } from "@/lib/routePlanner";
import {
  BUS_MAX_CAPACITY,
  BUS_WOMEN_SEATS_MAX,
  type BusTelemetry,
  type ChargingDepot,
  type CrowdStatus,
  type DepotPowerSource,
  type GuardianReply,
  type JourneyPlan,
  type PassengerCategory,
  type PaymentMethod,
  type RouteId,
  type SharedTrip,
  type SharedTripStatus,
  type TicketRecord,
  type TrafficLevel,
  type TransitRoute,
  type UserProfile,
} from "@/types/transit";

/** Ensures an anonymous guest judge session exists before authenticated writes. */
async function ensureDemoAuth(): Promise<void> {
  if (!auth.currentUser) {
    try {
      await signInAnonymously(auth);
    } catch {
      // Best-effort if offline.
    }
  }
}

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

/** Stops left to ride, including the trip to the terminus and back if needed. */
export function countStopsAway(
  busStopIndex: number,
  targetIndex: number,
  totalStops: number,
  direction: 1 | -1 = 1
): number {
  if (totalStops < 2) return 99;
  const lap = 2 * (totalStops - 1);
  // Unroll the line into one lap: out along it, then back.
  const at = direction === 1 ? busStopIndex : lap - busStopIndex;
  const ahead = (position: number) => (((position - at) % lap) + lap) % lap;
  return Math.min(ahead(targetIndex), ahead(lap - targetIndex));
}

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
  currentStatus?: SharedTripStatus,
  direction: 1 | -1 = 1
): SharedTripStatus {
  if (currentStatus === "picked_up") return "picked_up";
  if (currentStatus === "arrived") return "arrived";

  if (busStopIndex === destinationStopIndex) return "arrived";

  const stopsAway = countStopsAway(
    busStopIndex,
    destinationStopIndex,
    route?.stops.length ?? 0,
    direction
  );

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
    safeDestIdx,
    undefined,
    input.bus.direction ?? 1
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
  route?: TransitRoute,
  direction: 1 | -1 = 1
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
        trip.status,
        direction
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

interface BusPosition {
  stopIndex: number;
  lat: number;
  lng: number;
  direction: 1 | -1;
}

/** Adds one rider to the bus and keeps crowd status and women's seats in step. */
async function boardPassenger(
  busId: string,
  nowIso: string
): Promise<BusPosition | null> {
  const busRef = doc(db, "buses", busId);
  return runTransaction(db, async (tx) => {
    const busSnap = await tx.get(busRef);
    if (!busSnap.exists()) return null;
    const bus = busSnap.data() as BusTelemetry;
    const nextCount = Math.min(BUS_MAX_CAPACITY, (bus.passengerCount ?? 0) + 1);
    const currentWomen =
      typeof bus.womenSeatsAvailable === "number" ? bus.womenSeatsAvailable : 6;

    tx.update(busRef, {
      passengerCount: nextCount,
      crowdStatus: deriveCrowdStatus(nextCount),
      womenSeatsAvailable:
        nextCount >= 58
          ? 0
          : nextCount % 4 === 0
            ? Math.max(0, currentWomen - 1)
            : currentWomen,
      updatedAt: nowIso,
    });
    return {
      stopIndex: bus.currentStopIndex,
      lat: bus.lat,
      lng: bus.lng,
      direction: bus.direction ?? 1,
    };
  });
}

/** Marks passes a rider bought in the app, before any conductor sees them. */
export const SELF_SERVICE_UID = "self-service";

/** Creates the rider's QR pass for a planned trip, including a two-bus trip. */
export async function createBoardingPass(
  plan: JourneyPlan,
  passengerCategory: PassengerCategory
): Promise<TicketRecord> {
  await ensureDemoAuth();
  const [first, second] = plan.legs;
  const last = second ?? first;
  const { payPkr, subsidyPkr } = applyConcession(
    plan.combinedFarePkr,
    passengerCategory
  );
  const uid = auth.currentUser?.uid;
  const id = `pass-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const record: TicketRecord = {
    id,
    routeId: first.routeId,
    busId: first.busId ?? "any",
    conductorUid: SELF_SERVICE_UID,
    ...(uid ? { passengerUid: uid } : {}),
    originStopName: first.boardStop.name,
    destinationStopName: last.dropStop.name,
    distanceKm: plan.rideDistanceKm,
    farePkr: payPkr,
    passengerCategory,
    subsidyPkr,
    ...(second && plan.transfer
      ? {
          transferRouteId: second.routeId,
          transferStopName: plan.transfer.toStop.name,
        }
      : {}),
    paymentMethod: "QR_Wallet",
    status: "issued",
    issuedAt: new Date().toISOString(),
  };
  await setDoc(doc(db, "tickets", id), record);
  return record;
}

/**
 * A pass goes issued -> validated on its first bus. A two-bus pass then goes
 * validated -> synced on the second.
 */
export function passNeedsCheckOn(ticket: TicketRecord, routeId: RouteId): boolean {
  if (ticket.conductorUid !== SELF_SERVICE_UID) return false;
  return (
    (ticket.status === "issued" && ticket.routeId === routeId) ||
    (ticket.status === "validated" && ticket.transferRouteId === routeId)
  );
}

export async function verifyBoardingPass(
  ticketId: string,
  bus: BusTelemetry
): Promise<void> {
  await ensureDemoAuth();
  const ref = doc(db, "tickets", ticketId);
  const nowIso = new Date().toISOString();
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("This pass no longer exists.");
    const ticket = snap.data() as TicketRecord;
    if (!passNeedsCheckOn(ticket, bus.routeId)) {
      throw new Error("This pass was already checked or is for another line.");
    }
    tx.update(ref, {
      status: ticket.status === "issued" ? "validated" : "synced",
      verifiedByBusId: bus.id,
      verifiedAt: nowIso,
    });
  });
  await boardPassenger(bus.id, nowIso);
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
  passengerCategory?: PassengerCategory;
  route?: TransitRoute;
}

export async function issueTicket(
  input: IssueTicketInput
): Promise<TicketRecord> {
  await ensureDemoAuth();
  const uid = auth.currentUser?.uid ?? "demo-conductor";
  const ticketId = `tkt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const passengerCategory = input.passengerCategory ?? "regular";
  const { payPkr: farePkr, subsidyPkr } = applyConcession(
    calculateSmtaFarePkr(input.distanceKm),
    passengerCategory
  );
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
    ...(passengerCategory === "regular"
      ? {}
      : { passengerCategory, subsidyPkr }),
    paymentMethod: input.paymentMethod,
    status: input.paymentMethod === "Breeze_Card_Tap" ? "synced" : "issued",
    issuedAt: nowIso,
    ...(input.breezeCardId && input.breezeCardId.trim().length >= 4
      ? { breezeCardId: input.breezeCardId.trim() }
      : {}),
  };

  await setDoc(doc(db, "tickets", ticketId), record);

  const syncedBusState = await boardPassenger(input.busId, nowIso);

  // Sync active Safar-Guard trips when QR_Wallet or Breeze_Card_Tap boarding occurs.
  if (
    syncedBusState &&
    (input.paymentMethod === "QR_Wallet" ||
      input.paymentMethod === "Breeze_Card_Tap")
  ) {
    const state = syncedBusState;
    await syncSharedTripsForBusState(
      input.busId,
      state.stopIndex,
      state.lat,
      state.lng,
      input.route,
      state.direction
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
  await ensureDemoAuth();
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
  await ensureDemoAuth();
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
  await ensureDemoAuth();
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
  await ensureDemoAuth();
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
  await ensureDemoAuth();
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
  await ensureDemoAuth();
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
  await ensureDemoAuth();
  await updateDoc(doc(db, "buses", busId), {
    isHybridFallback: enableFallback,
    activeStatus: enableFallback ? "fallback_dispatched" : "on_route",
    updatedAt: new Date().toISOString(),
  });
}

/** Share of the gap between two stops a bus covers per simulator tick. */
const STEP_SHARE = 0.34;

/**
 * Moves every active bus part of the way to its next stop, turning round at the
 * ends of the line. Run at >= 1500ms intervals per AGENTS.md.
 */
export async function stepBusesAlongRoutes(
  buses: BusTelemetry[],
  routes: TransitRoute[]
): Promise<void> {
  if (!Array.isArray(buses) || !Array.isArray(routes) || buses.length === 0 || routes.length === 0) {
    return;
  }
  await ensureDemoAuth();
  const nowIso = new Date().toISOString();
  const updates: { id: string; data: Partial<BusTelemetry> }[] = [];
  const arrivals: { bus: BusTelemetry; index: number; route: TransitRoute; direction: 1 | -1 }[] = [];

  for (const bus of buses) {
    if (bus.activeStatus === "maintenance") continue;
    const route = routes.find((r) => r.id === bus.routeId);
    if (!route || !Array.isArray(route.stops) || route.stops.length < 2) continue;

    const last = route.stops.length - 1;
    const rawAt = Number.isFinite(bus.currentStopIndex)
      ? Math.trunc(bus.currentStopIndex)
      : 0;
    const at = Math.min(Math.max(rawAt, 0), last);
    let direction: 1 | -1 = bus.direction === -1 ? -1 : 1;
    if (at + direction > last || at + direction < 0) {
      direction = direction === 1 ? -1 : 1;
    }

    const from = route.stops[at];
    const to = route.stops[at + direction];
    if (!from || !to) continue;
    const busLat = Number.isFinite(bus.lat) ? bus.lat : from.lat;
    const busLng = Number.isFinite(bus.lng) ? bus.lng : from.lng;
    const gap = getDistanceKm(from.lat, from.lng, to.lat, to.lng);
    const left = getDistanceKm(busLat, busLng, to.lat, to.lng);
    const share = gap > 0 ? Math.max(0, 1 - left / gap) + STEP_SHARE : 1;
    const arrived = share >= 0.98;

    const index = arrived ? at + direction : at;
    if (arrived && (index === last || index === 0)) {
      direction = index === 0 ? 1 : -1;
    }
    const next = route.stops[index + direction] ?? to;
    const currentBattery = Number.isFinite(bus.batteryPercent)
      ? bus.batteryPercent
      : 50;
    const battery = arrived ? Math.max(5, currentBattery - 1) : currentBattery;
    const kmLeft =
      Math.abs(next.kmFromOrigin - route.stops[index].kmFromOrigin) *
      (arrived ? 1 : 1 - share);
    const nextLat = arrived ? to.lat : from.lat + (to.lat - from.lat) * share;
    const nextLng = arrived ? to.lng : from.lng + (to.lng - from.lng) * share;
    if (!Number.isFinite(nextLat) || !Number.isFinite(nextLng)) continue;

    updates.push({
      id: bus.id,
      data: {
        lat: nextLat,
        lng: nextLng,
        headingDeg: headingBetween(from, to),
        direction,
        currentStopIndex: index,
        nextStopId: next.id,
        nextStopName: next.name,
        etaMinutes:
          Math.max(1, Math.round((kmLeft / 22) * 60)) + (bus.delayMins ?? 0),
        speedKmh:
          bus.trafficAhead === "heavy_gridlock"
            ? 12
            : bus.trafficAhead === "moderate"
              ? 24
              : 32 + ((index * 5) % 14),
        batteryPercent: battery,
        estimatedRangeKm: battery * 2,
        activeStatus: bus.isHybridFallback
          ? "fallback_dispatched"
          : battery < 25
            ? "charging_needed"
            : "on_route",
        updatedAt: nowIso,
      },
    });
    if (arrived) arrivals.push({ bus, index, route, direction });
  }

  // Security rules cap the work done per request, so commit a few at a time.
  const commits: Promise<void>[] = [];
  for (let i = 0; i < updates.length; i += 4) {
    const batch = writeBatch(db);
    for (const u of updates.slice(i, i + 4)) {
      batch.update(doc(db, "buses", u.id), u.data);
    }
    commits.push(batch.commit());
  }
  await Promise.all(commits);

  await Promise.all(
    arrivals.map(({ bus, index, route, direction }) =>
      syncSharedTripsForBusState(
        bus.id,
        index,
        route.stops[index].lat,
        route.stops[index].lng,
        route,
        direction
      )
    )
  );
}

function headingBetween(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const dx = (b.lng - a.lng) * Math.cos((a.lat * Math.PI) / 180);
  const deg = (Math.atan2(dx, b.lat - a.lat) * 180) / Math.PI;
  return Math.round((deg + 360) % 360);
}
