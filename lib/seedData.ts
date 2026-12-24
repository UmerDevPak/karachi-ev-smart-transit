import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import type {
  BusTelemetry,
  ChargingDepot,
  SharedTrip,
  TicketRecord,
  TransitRoute,
} from "@/types/transit";

export const SEED_ROUTES: TransitRoute[] = [
  {
    id: "EV-1",
    code: "EV-1",
    name: "EV-1: Malir Cantt – Dolmen Mall Clifton",
    origin: "Malir Cantt",
    destination: "Dolmen Mall Clifton",
    totalDistanceKm: 24,
    baseFarePkr: 80,
    extendedFarePkr: 120,
    headwayMinutes: 12,
    isActive: true,
    colorHex: "#10b981",
    stops: [
      {
        id: "ev1-malir-cantt",
        name: "Malir Cantt",
        urduName: "ملیر کینٹ",
        lat: 24.9465,
        lng: 67.2063,
        kmFromOrigin: 0,
      },
      {
        id: "ev1-tank-chowk",
        name: "Tank Chowk",
        urduName: "ٹینک چوک",
        lat: 24.9225,
        lng: 67.1986,
        kmFromOrigin: 2.8,
      },
      {
        id: "ev1-model-colony",
        name: "Model Colony",
        urduName: "ماڈل کالونی",
        lat: 24.9012,
        lng: 67.1858,
        kmFromOrigin: 5.5,
      },
      {
        id: "ev1-airport-gate",
        name: "Airport / Colony Gate",
        urduName: "ایئرپورٹ / کالونی گیٹ",
        lat: 24.8924,
        lng: 67.1592,
        kmFromOrigin: 8.4,
      },
      {
        id: "ev1-drigh-road",
        name: "Drigh Road",
        urduName: "ڈرگ روڈ",
        lat: 24.8837,
        lng: 67.1258,
        kmFromOrigin: 12.0,
      },
      {
        id: "ev1-karsaz",
        name: "Karsaz",
        urduName: "کارساز",
        lat: 24.8752,
        lng: 67.0956,
        kmFromOrigin: 15.1,
      },
      {
        id: "ev1-nursery",
        name: "Nursery",
        urduName: "نرسری",
        lat: 24.8648,
        lng: 67.0686,
        kmFromOrigin: 18.0,
      },
      {
        id: "ev1-ftc",
        name: "FTC",
        urduName: "ایف ٹی سی",
        lat: 24.8592,
        lng: 67.0568,
        kmFromOrigin: 19.5,
      },
      {
        id: "ev1-metropole",
        name: "Metropole",
        urduName: "میٹروپول",
        lat: 24.8505,
        lng: 67.0308,
        kmFromOrigin: 21.8,
      },
      {
        id: "ev1-dolmen-clifton",
        name: "Dolmen Mall Clifton",
        urduName: "ڈولمین مال کلفٹن",
        lat: 24.8021,
        lng: 67.0295,
        kmFromOrigin: 24.0,
      },
    ],
    polyline: [
      { lat: 24.9465, lng: 67.2063 },
      { lat: 24.9225, lng: 67.1986 },
      { lat: 24.9012, lng: 67.1858 },
      { lat: 24.8924, lng: 67.1592 },
      { lat: 24.8837, lng: 67.1258 },
      { lat: 24.8752, lng: 67.0956 },
      { lat: 24.8648, lng: 67.0686 },
      { lat: 24.8592, lng: 67.0568 },
      { lat: 24.8505, lng: 67.0308 },
      { lat: 24.8021, lng: 67.0295 },
    ],
  },
  {
    id: "EV-3",
    code: "EV-3",
    name: "EV-3: Malir Cantt Check Post 5 – Numaish",
    origin: "Malir Cantt Check Post 5",
    destination: "Numaish",
    totalDistanceKm: 21,
    baseFarePkr: 80,
    extendedFarePkr: 120,
    headwayMinutes: 10,
    isActive: true,
    colorHex: "#38bdf8",
    detourNotice:
      "Red Line BRT construction bottlenecks along University Rd / Hasan Square.",
    stops: [
      {
        id: "ev3-cp5",
        name: "Malir Cantt Check Post 5",
        urduName: "چیک پوسٹ 5",
        lat: 24.9571,
        lng: 67.2115,
        kmFromOrigin: 0,
      },
      {
        id: "ev3-safoora",
        name: "Safoora Chowrangi",
        urduName: "صفورا چورنگی",
        lat: 24.9438,
        lng: 67.1542,
        kmFromOrigin: 5.4,
      },
      {
        id: "ev3-nipa",
        name: "NIPA",
        urduName: "نیپا",
        lat: 24.9182,
        lng: 67.0978,
        kmFromOrigin: 11.2,
      },
      {
        id: "ev3-gulshan",
        name: "Gulshan Chowrangi",
        urduName: "گلشن چورنگی",
        lat: 24.9269,
        lng: 67.0894,
        kmFromOrigin: 12.8,
      },
      {
        id: "ev3-hasan-sq",
        name: "Hasan Square",
        urduName: "حسن اسکوائر",
        lat: 24.8998,
        lng: 67.0772,
        kmFromOrigin: 15.5,
      },
      {
        id: "ev3-pib",
        name: "PIB Colony",
        urduName: "پی آئی بی کالونی",
        lat: 24.8878,
        lng: 67.0596,
        kmFromOrigin: 17.6,
      },
      {
        id: "ev3-gurumandir",
        name: "Gurumandir",
        urduName: "گرومندر",
        lat: 24.8781,
        lng: 67.0431,
        kmFromOrigin: 19.4,
      },
      {
        id: "ev3-numaish",
        name: "Numaish",
        urduName: "نمائش",
        lat: 24.8726,
        lng: 67.0372,
        kmFromOrigin: 21.0,
        isBreezeTransfer: true,
      },
    ],
    polyline: [
      { lat: 24.9571, lng: 67.2115 },
      { lat: 24.9438, lng: 67.1542 },
      { lat: 24.9182, lng: 67.0978 },
      { lat: 24.9269, lng: 67.0894 },
      { lat: 24.8998, lng: 67.0772 },
      { lat: 24.8878, lng: 67.0596 },
      { lat: 24.8781, lng: 67.0431 },
      { lat: 24.8726, lng: 67.0372 },
    ],
  },
];

export function createSeedBuses(
  nowIso = new Date().toISOString()
): BusTelemetry[] {
  return [
    {
      id: "EV-1-01",
      fleetNumber: "EV-1-01",
      routeId: "EV-1",
      driverName: "Kamran Siddiqui",
      lat: 24.8752,
      lng: 67.0956,
      headingDeg: 252,
      speedKmh: 28,
      batteryPercent: 18,
      estimatedRangeKm: 36,
      crowdStatus: "standing",
      passengerCount: 46,
      capacity: 60,
      womenSeatsAvailable: 3,
      trafficAhead: "moderate",
      delayMins: 5,
      currentStopIndex: 5,
      nextStopId: "ev1-nursery",
      nextStopName: "Nursery",
      etaMinutes: 5,
      activeStatus: "charging_needed",
      isHybridFallback: false,
      assignedDepotId: null,
      acEnabled: true,
      updatedAt: nowIso,
    },
    {
      id: "EV-1-02",
      fleetNumber: "EV-1-02",
      routeId: "EV-1",
      driverName: "Farhan Qureshi",
      lat: 24.8837,
      lng: 67.1258,
      headingDeg: 245,
      speedKmh: 38,
      batteryPercent: 74,
      estimatedRangeKm: 148,
      crowdStatus: "seats_available",
      passengerCount: 24,
      capacity: 60,
      womenSeatsAvailable: 8,
      trafficAhead: "clear",
      delayMins: 0,
      currentStopIndex: 4,
      nextStopId: "ev1-karsaz",
      nextStopName: "Karsaz",
      etaMinutes: 4,
      activeStatus: "on_route",
      isHybridFallback: false,
      assignedDepotId: null,
      acEnabled: true,
      updatedAt: nowIso,
    },
    {
      id: "EV-3-01",
      fleetNumber: "EV-3-01",
      routeId: "EV-3",
      driverName: "Tariq Mehmood",
      lat: 24.9182,
      lng: 67.0978,
      headingDeg: 230,
      speedKmh: 18,
      batteryPercent: 62,
      estimatedRangeKm: 124,
      crowdStatus: "standing",
      passengerCount: 49,
      capacity: 60,
      womenSeatsAvailable: 2,
      trafficAhead: "heavy_gridlock",
      delayMins: 12,
      currentStopIndex: 2,
      nextStopId: "ev3-gulshan",
      nextStopName: "Gulshan Chowrangi",
      etaMinutes: 9,
      activeStatus: "on_route",
      isHybridFallback: false,
      assignedDepotId: null,
      acEnabled: true,
      updatedAt: nowIso,
    },
    {
      id: "EV-3-02",
      fleetNumber: "EV-3-02",
      routeId: "EV-3",
      driverName: "Nadeem Baloch",
      lat: 24.8998,
      lng: 67.0772,
      headingDeg: 222,
      speedKmh: 22,
      batteryPercent: 22,
      estimatedRangeKm: 44,
      crowdStatus: "full",
      passengerCount: 58,
      capacity: 60,
      womenSeatsAvailable: 0,
      trafficAhead: "moderate",
      delayMins: 5,
      currentStopIndex: 4,
      nextStopId: "ev3-pib",
      nextStopName: "PIB Colony",
      etaMinutes: 6,
      activeStatus: "on_route",
      isHybridFallback: false,
      assignedDepotId: null,
      acEnabled: true,
      updatedAt: nowIso,
    },
  ];
}

export function createSeedDepots(
  nowIso = new Date().toISOString()
): ChargingDepot[] {
  return [
    {
      id: "mehran-depot",
      name: "Mehran Depot (Malir)",
      lat: 24.8768,
      lng: 67.1765,
      totalChargers: 6,
      availableChargers: 4,
      powerSource: "KE_Grid",
      gridVoltageKv: 11.0,
      solarReservePct: 78,
      activeLoadKw: 320,
      loadSheddingWindow: "14:00 - 16:00 PKT",
      updatedAt: nowIso,
    },
    {
      id: "clifton-solar-hub",
      name: "Clifton Solar Fast Hub",
      lat: 24.8124,
      lng: 67.0332,
      totalChargers: 4,
      availableChargers: 3,
      powerSource: "Solar_Backup",
      gridVoltageKv: 10.9,
      solarReservePct: 95,
      activeLoadKw: 150,
      updatedAt: nowIso,
    },
    {
      id: "gulshan-solar-hub",
      name: "Gulshan Solar Hub",
      lat: 24.9195,
      lng: 67.0935,
      totalChargers: 4,
      availableChargers: 2,
      powerSource: "Solar_Backup",
      gridVoltageKv: 10.8,
      solarReservePct: 89,
      activeLoadKw: 210,
      updatedAt: nowIso,
    },
    {
      id: "up-more-depot",
      name: "UP More Depot",
      lat: 24.9838,
      lng: 67.0654,
      totalChargers: 5,
      availableChargers: 3,
      powerSource: "KE_Grid",
      gridVoltageKv: 11.1,
      solarReservePct: 74,
      activeLoadKw: 270,
      updatedAt: nowIso,
    },
  ];
}

export function createSeedTickets(
  conductorUid: string,
  nowIso = new Date().toISOString()
): TicketRecord[] {
  return [
    {
      id: "demo-tkt-01",
      routeId: "EV-1",
      busId: "EV-1-02",
      conductorUid,
      originStopName: "Malir Cantt",
      destinationStopName: "Karsaz",
      distanceKm: 15.1,
      farePkr: 120,
      paymentMethod: "Breeze_Card_Tap",
      breezeCardId: "BRZ-KHI-8821",
      status: "synced",
      issuedAt: nowIso,
    },
    {
      id: "demo-tkt-02",
      routeId: "EV-1",
      busId: "EV-1-01",
      conductorUid,
      originStopName: "Drigh Road",
      destinationStopName: "FTC",
      distanceKm: 7.5,
      farePkr: 80,
      paymentMethod: "QR_Wallet",
      status: "validated",
      issuedAt: nowIso,
    },
    {
      id: "demo-tkt-03",
      routeId: "EV-3",
      busId: "EV-3-01",
      conductorUid,
      originStopName: "NIPA",
      destinationStopName: "Numaish",
      distanceKm: 9.8,
      farePkr: 80,
      paymentMethod: "Cash",
      status: "issued",
      issuedAt: nowIso,
    },
  ];
}

export const SEED_BUSES: BusTelemetry[] = createSeedBuses(
  new Date(0).toISOString()
);

export const SEED_DEPOTS: ChargingDepot[] = createSeedDepots(
  new Date(0).toISOString()
);

let seedInFlight: Promise<void> | null = null;

/**
 * Batch-resets routes, buses, chargingDepots, and baseline demo tickets in Firestore
 * in under 2 seconds for instant judge pitch resets.
 */
export async function resetDemoFirestore(): Promise<void> {
  const uid = auth.currentUser?.uid ?? "demo-judge";
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);

  for (const route of SEED_ROUTES) {
    batch.set(doc(db, "routes", route.id), route);
  }
  for (const bus of createSeedBuses(nowIso)) {
    batch.set(doc(db, "buses", bus.id), bus);
  }
  for (const depot of createSeedDepots(nowIso)) {
    batch.set(doc(db, "chargingDepots", depot.id), depot);
  }

  const sampleTickets = createSeedTickets(uid, nowIso);
  const existingTicketSnaps = await Promise.all(
    sampleTickets.map((t) => getDoc(doc(db, "tickets", t.id)))
  );
  sampleTickets.forEach((ticket, idx) => {
    if (!existingTicketSnaps[idx]?.exists()) {
      batch.set(doc(db, "tickets", ticket.id), ticket);
    }
  });

  // Baseline demo Safar-Guard trip for instant `/track/demo-trip-01` judging.
  const demoTripRef = doc(db, "sharedTrips", "demo-trip-01");
  const existingDemoTripSnap = await getDoc(demoTripRef);
  const existingCreatedAt = existingDemoTripSnap.exists()
    ? (existingDemoTripSnap.data() as SharedTrip).createdAt
    : nowIso;
  const demoTrip: SharedTrip = {
    id: "demo-trip-01",
    busId: "EV-1-01",
    routeId: "EV-1",
    passengerName: "Ayesha / Student Pass",
    guardianName: "Tariq (Father)",
    boardingStop: "Karsaz",
    destinationStop: "FTC",
    destinationStopIndex: 7,
    status: "approaching_pickup",
    createdAt: existingCreatedAt,
    updatedAt: nowIso,
  };
  batch.set(demoTripRef, demoTrip);

  await batch.commit();
}

/**
 * Seeds Firestore once if `buses`, `chargingDepots`, or `routes` are empty.
 * Also upgrades older seeded bus docs missing `trafficAhead`/`womenSeatsAvailable`.
 */
export async function seedIfEmpty(): Promise<void> {
  if (!auth.currentUser) return;
  if (seedInFlight) return seedInFlight;

  seedInFlight = (async () => {
    try {
      const [busesSnap, depotsSnap, routesSnap] = await Promise.all([
        getDocs(query(collection(db, "buses"), limit(1))),
        getDocs(query(collection(db, "chargingDepots"), limit(1))),
        getDocs(query(collection(db, "routes"), limit(1))),
      ]);

      const firstBus = busesSnap.docs[0]?.data() as Partial<BusTelemetry> | undefined;
      const needsUpgrade =
        !firstBus ||
        typeof firstBus.womenSeatsAvailable !== "number" ||
        typeof firstBus.trafficAhead !== "string";

      if (busesSnap.empty || depotsSnap.empty || routesSnap.empty || needsUpgrade) {
        await resetDemoFirestore();
      }
    } finally {
      seedInFlight = null;
    }
  })();

  return seedInFlight;
}
