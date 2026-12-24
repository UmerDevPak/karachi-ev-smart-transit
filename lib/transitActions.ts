import {
  doc,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { calculateSmtaFarePkr } from "@/lib/haversine";
import type {
  BusTelemetry,
  ChargingDepot,
  CrowdStatus,
  DepotPowerSource,
  PaymentMethod,
  RouteId,
  TicketRecord,
  TransitRoute,
} from "@/types/transit";

export interface IssueTicketInput {
  routeId: RouteId;
  busId: string;
  originStopName: string;
  destinationStopName: string;
  distanceKm: number;
  paymentMethod: PaymentMethod;
  breezeCardId?: string;
}

export async function issueTicket(
  input: IssueTicketInput
): Promise<TicketRecord> {
  const uid = auth.currentUser?.uid ?? "demo-conductor";
  const ticketId = `tkt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const farePkr = calculateSmtaFarePkr(input.distanceKm);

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
    issuedAt: new Date().toISOString(),
    ...(input.breezeCardId && input.breezeCardId.trim().length >= 4
      ? { breezeCardId: input.breezeCardId.trim() }
      : {}),
  };

  await setDoc(doc(db, "tickets", ticketId), record);
  return record;
}

const CROWD_PASSENGER_ESTIMATE: Record<CrowdStatus, number> = {
  seats_available: 16,
  standing: 32,
  full: 44,
};

export async function updateBusCrowdStatus(
  busId: string,
  crowdStatus: CrowdStatus
): Promise<void> {
  await updateDoc(doc(db, "buses", busId), {
    crowdStatus,
    passengerCount: CROWD_PASSENGER_ESTIMATE[crowdStatus],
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
 * Advances active buses smoothly along their assigned TransitRoute stops.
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
  let updatesCount = 0;

  for (const bus of buses) {
    if (bus.activeStatus === "maintenance") continue;
    const route = routeMap.get(bus.routeId);
    if (!route || route.stops.length < 2) continue;

    const currentIdx = bus.currentStopIndex % route.stops.length;
    const nextIdx = (currentIdx + 1) % route.stops.length;
    const targetStop = route.stops[nextIdx];
    const upcomingStop = route.stops[(nextIdx + 1) % route.stops.length];

    const nextBattery = Math.max(5, bus.batteryPercent - 1);
    const nextStatus =
      bus.isHybridFallback
        ? "fallback_dispatched"
        : nextBattery < 25
          ? "charging_needed"
          : "on_route";

    batch.update(doc(db, "buses", bus.id), {
      lat: targetStop.lat,
      lng: targetStop.lng,
      currentStopIndex: nextIdx,
      nextStopId: upcomingStop.id,
      nextStopName: upcomingStop.name,
      etaMinutes: 3 + (nextIdx % 4),
      speedKmh: 26 + ((nextIdx * 5) % 16),
      batteryPercent: nextBattery,
      estimatedRangeKm: nextBattery * 2,
      activeStatus: nextStatus,
      updatedAt: nowIso,
    });
    updatesCount += 1;
  }

  if (updatesCount > 0) {
    await batch.commit();
  }
}
