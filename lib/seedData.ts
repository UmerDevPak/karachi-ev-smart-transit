import { signInAnonymously } from "firebase/auth";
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
import { getLine } from "@/lib/lines";
import type {
  BusTelemetry,
  ChargingDepot,
  RouteId,
  SharedTrip,
  TicketRecord,
  TransitRoute,
} from "@/types/transit";

function identity(id: RouteId, headsignText: string) {
  const line = getLine(id);
  return {
    colorHex: line.lineColor,
    lineColor: line.lineColor,
    badgeBg: line.badgeBg,
    headsignText,
    corridorType: line.corridorType,
    serviceStatus: line.serviceStatus,
    fleetTags: line.fleetTags,
  };
}

/** Marks every stop that shares its name with a stop on another line. */
function withInterchanges(routes: TransitRoute[]): TransitRoute[] {
  return routes.map((route) => ({
    ...route,
    stops: route.stops.map((stop) => {
      const others = routes
        .filter(
          (r) => r.id !== route.id && r.stops.some((s) => s.name === stop.name)
        )
        .map((r) => r.id);
      return others.length > 0 ? { ...stop, interchangeWith: others } : stop;
    }),
  }));
}

// Stop coordinates and distances are approximate demo values.
export const SEED_ROUTES: TransitRoute[] = withInterchanges([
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
    ...identity("EV-1", "Dolmen Mall Clifton"),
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
    ...identity("EV-3", "Numaish"),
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
  {
    id: "RED-1",
    code: "RED-1",
    name: "RED-1: Malir Halt – Numaish (Red Line BRT)",
    origin: "Malir Halt",
    destination: "Numaish",
    totalDistanceKm: 28.5,
    baseFarePkr: 80,
    extendedFarePkr: 120,
    headwayMinutes: 8,
    isActive: true,
    ...identity("RED-1", "Numaish"),
    detourNotice:
      "Trial corridor. Red Line BRT is still under construction along University Road.",
    stops: [
      {
        id: "red1-malir-halt",
        name: "Malir Halt",
        urduName: "ملیر ہالٹ",
        lat: 24.8846,
        lng: 67.1772,
        kmFromOrigin: 0,
      },
      {
        id: "red1-tank-chowk",
        name: "Tank Chowk",
        urduName: "ٹینک چوک",
        lat: 24.9225,
        lng: 67.1986,
        kmFromOrigin: 5.6,
      },
      {
        id: "red1-safoora",
        name: "Safoora Chowrangi",
        urduName: "صفورا چورنگی",
        lat: 24.9438,
        lng: 67.1542,
        kmFromOrigin: 11.6,
      },
      {
        id: "red1-mosamiyat",
        name: "Mosamiyat (KU)",
        urduName: "موسمیات",
        lat: 24.9349,
        lng: 67.1331,
        kmFromOrigin: 14.3,
      },
      {
        id: "red1-nipa",
        name: "NIPA",
        urduName: "نیپا",
        lat: 24.9182,
        lng: 67.0978,
        kmFromOrigin: 19.1,
      },
      {
        id: "red1-urdu-uni",
        name: "Urdu University",
        urduName: "اردو یونیورسٹی",
        lat: 24.9123,
        lng: 67.0889,
        kmFromOrigin: 20.4,
      },
      {
        id: "red1-hasan-sq",
        name: "Hasan Square",
        urduName: "حسن اسکوائر",
        lat: 24.8998,
        lng: 67.0772,
        kmFromOrigin: 22.5,
      },
      {
        id: "red1-jail",
        name: "Jail Chowrangi",
        urduName: "جیل چورنگی",
        lat: 24.8842,
        lng: 67.0561,
        kmFromOrigin: 25.8,
      },
      {
        id: "red1-numaish",
        name: "Numaish",
        urduName: "نمائش",
        lat: 24.8726,
        lng: 67.0372,
        kmFromOrigin: 28.5,
        isBreezeTransfer: true,
      },
    ],
    polyline: [
      { lat: 24.8846, lng: 67.1772 },
      { lat: 24.9225, lng: 67.1986 },
      { lat: 24.9438, lng: 67.1542 },
      { lat: 24.9349, lng: 67.1331 },
      { lat: 24.9182, lng: 67.0978 },
      { lat: 24.9123, lng: 67.0889 },
      { lat: 24.8998, lng: 67.0772 },
      { lat: 24.8842, lng: 67.0561 },
      { lat: 24.8726, lng: 67.0372 },
    ],
  },
  {
    id: "GRN-1",
    code: "GRN-1",
    name: "GRN-1: Surjani – Numaish (Green Line BRT)",
    origin: "Abdullah Chowk (Surjani)",
    destination: "Numaish",
    totalDistanceKm: 21.9,
    baseFarePkr: 80,
    extendedFarePkr: 120,
    headwayMinutes: 5,
    isActive: true,
    ...identity("GRN-1", "Numaish"),
    stops: [
      {
        id: "grn1-surjani",
        name: "Abdullah Chowk (Surjani)",
        urduName: "عبداللہ چوک سرجانی",
        lat: 25.0262,
        lng: 67.0651,
        kmFromOrigin: 0,
      },
      {
        id: "grn1-up-more",
        name: "UP More",
        urduName: "یو پی موڑ",
        lat: 24.9838,
        lng: 67.0654,
        kmFromOrigin: 5.6,
      },
      {
        id: "grn1-nagan",
        name: "Nagan Chowrangi",
        urduName: "ناگن چورنگی",
        lat: 24.9668,
        lng: 67.0669,
        kmFromOrigin: 7.8,
      },
      {
        id: "grn1-nazimabad",
        name: "Nazimabad",
        urduName: "ناظم آباد",
        lat: 24.917,
        lng: 67.0312,
        kmFromOrigin: 15.6,
      },
      {
        id: "grn1-patel-para",
        name: "Patel Para",
        urduName: "پٹیل پاڑہ",
        lat: 24.8859,
        lng: 67.0398,
        kmFromOrigin: 19.8,
      },
      {
        id: "grn1-gurumandir",
        name: "Gurumandir",
        urduName: "گرومندر",
        lat: 24.8781,
        lng: 67.0431,
        kmFromOrigin: 20.9,
      },
      {
        id: "grn1-numaish",
        name: "Numaish",
        urduName: "نمائش",
        lat: 24.8726,
        lng: 67.0372,
        kmFromOrigin: 21.9,
        isBreezeTransfer: true,
      },
    ],
    polyline: [
      { lat: 25.0262, lng: 67.0651 },
      { lat: 24.9838, lng: 67.0654 },
      { lat: 24.9668, lng: 67.0669 },
      { lat: 24.917, lng: 67.0312 },
      { lat: 24.8859, lng: 67.0398 },
      { lat: 24.8781, lng: 67.0431 },
      { lat: 24.8726, lng: 67.0372 },
    ],
  },
]);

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
    {
      id: "EV-1-03",
      fleetNumber: "EV-1-03",
      routeId: "EV-1",
      driverName: "Asif Memon",
      lat: 24.8505,
      lng: 67.0308,
      headingDeg: 70,
      speedKmh: 32,
      batteryPercent: 81,
      estimatedRangeKm: 162,
      crowdStatus: "seats_available",
      passengerCount: 19,
      capacity: 60,
      womenSeatsAvailable: 9,
      trafficAhead: "clear",
      delayMins: 0,
      direction: -1,
      currentStopIndex: 8,
      nextStopId: "ev1-ftc",
      nextStopName: "FTC",
      etaMinutes: 6,
      activeStatus: "on_route",
      isHybridFallback: false,
      assignedDepotId: null,
      acEnabled: true,
      updatedAt: nowIso,
    },
    {
      id: "EV-3-03",
      fleetNumber: "EV-3-03",
      routeId: "EV-3",
      driverName: "Junaid Alvi",
      lat: 24.8781,
      lng: 67.0431,
      headingDeg: 45,
      speedKmh: 26,
      batteryPercent: 69,
      estimatedRangeKm: 138,
      crowdStatus: "seats_available",
      passengerCount: 31,
      capacity: 60,
      womenSeatsAvailable: 6,
      trafficAhead: "clear",
      delayMins: 0,
      direction: -1,
      currentStopIndex: 6,
      nextStopId: "ev3-pib",
      nextStopName: "PIB Colony",
      etaMinutes: 5,
      activeStatus: "on_route",
      isHybridFallback: false,
      assignedDepotId: null,
      acEnabled: true,
      updatedAt: nowIso,
    },
    {
      id: "RED-1-01",
      fleetNumber: "RED-1-01",
      routeId: "RED-1",
      driverName: "Imran Shaikh",
      lat: 24.8846,
      lng: 67.1772,
      headingDeg: 20,
      speedKmh: 34,
      batteryPercent: 82,
      estimatedRangeKm: 164,
      crowdStatus: "seats_available",
      passengerCount: 28,
      capacity: 60,
      womenSeatsAvailable: 7,
      trafficAhead: "clear",
      delayMins: 0,
      direction: 1,
      currentStopIndex: 0,
      nextStopId: "red1-tank-chowk",
      nextStopName: "Tank Chowk",
      etaMinutes: 5,
      activeStatus: "on_route",
      isHybridFallback: false,
      assignedDepotId: null,
      acEnabled: true,
      updatedAt: nowIso,
    },
    {
      id: "RED-1-02",
      fleetNumber: "RED-1-02",
      routeId: "RED-1",
      driverName: "Bilal Ansari",
      lat: 24.9182,
      lng: 67.0978,
      headingDeg: 230,
      speedKmh: 14,
      batteryPercent: 57,
      estimatedRangeKm: 114,
      crowdStatus: "standing",
      passengerCount: 52,
      capacity: 60,
      womenSeatsAvailable: 1,
      trafficAhead: "heavy_gridlock",
      delayMins: 12,
      direction: 1,
      currentStopIndex: 4,
      nextStopId: "red1-urdu-uni",
      nextStopName: "Urdu University",
      etaMinutes: 9,
      activeStatus: "on_route",
      isHybridFallback: false,
      assignedDepotId: null,
      acEnabled: true,
      updatedAt: nowIso,
    },
    {
      id: "RED-1-03",
      fleetNumber: "RED-1-03",
      routeId: "RED-1",
      driverName: "Rashid Khan",
      lat: 24.8998,
      lng: 67.0772,
      headingDeg: 45,
      speedKmh: 24,
      batteryPercent: 71,
      estimatedRangeKm: 142,
      crowdStatus: "seats_available",
      passengerCount: 37,
      capacity: 60,
      womenSeatsAvailable: 4,
      trafficAhead: "moderate",
      delayMins: 5,
      direction: -1,
      currentStopIndex: 6,
      nextStopId: "red1-urdu-uni",
      nextStopName: "Urdu University",
      etaMinutes: 6,
      activeStatus: "on_route",
      isHybridFallback: false,
      assignedDepotId: null,
      acEnabled: true,
      updatedAt: nowIso,
    },
    {
      id: "GRN-1-01",
      fleetNumber: "GRN-1-01",
      routeId: "GRN-1",
      driverName: "Salman Raza",
      lat: 24.9838,
      lng: 67.0654,
      headingDeg: 178,
      speedKmh: 41,
      batteryPercent: 88,
      estimatedRangeKm: 176,
      crowdStatus: "standing",
      passengerCount: 44,
      capacity: 60,
      womenSeatsAvailable: 3,
      trafficAhead: "clear",
      delayMins: 0,
      direction: 1,
      currentStopIndex: 1,
      nextStopId: "grn1-nagan",
      nextStopName: "Nagan Chowrangi",
      etaMinutes: 4,
      activeStatus: "on_route",
      isHybridFallback: false,
      assignedDepotId: null,
      acEnabled: true,
      updatedAt: nowIso,
    },
    {
      id: "GRN-1-02",
      fleetNumber: "GRN-1-02",
      routeId: "GRN-1",
      driverName: "Waqas Ahmed",
      lat: 24.917,
      lng: 67.0312,
      headingDeg: 165,
      speedKmh: 38,
      batteryPercent: 64,
      estimatedRangeKm: 128,
      crowdStatus: "full",
      passengerCount: 58,
      capacity: 60,
      womenSeatsAvailable: 0,
      trafficAhead: "clear",
      delayMins: 0,
      direction: 1,
      currentStopIndex: 3,
      nextStopId: "grn1-patel-para",
      nextStopName: "Patel Para",
      etaMinutes: 5,
      activeStatus: "on_route",
      isHybridFallback: false,
      assignedDepotId: null,
      acEnabled: true,
      updatedAt: nowIso,
    },
    {
      id: "GRN-1-03",
      fleetNumber: "GRN-1-03",
      routeId: "GRN-1",
      driverName: "Zubair Hashmi",
      lat: 24.8781,
      lng: 67.0431,
      headingDeg: 340,
      speedKmh: 40,
      batteryPercent: 76,
      estimatedRangeKm: 152,
      crowdStatus: "seats_available",
      passengerCount: 22,
      capacity: 60,
      womenSeatsAvailable: 8,
      trafficAhead: "clear",
      delayMins: 0,
      direction: -1,
      currentStopIndex: 5,
      nextStopId: "grn1-patel-para",
      nextStopName: "Patel Para",
      etaMinutes: 3,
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
/** Remembered so a rejected seed is not retried by every hook on every screen. */
let seedFailure: Error | null = null;

/**
 * Batch-resets routes, buses, chargingDepots, and baseline demo tickets in Firestore
 * in under 2 seconds for instant judge pitch resets.
 */
export async function resetDemoFirestore(): Promise<void> {
  if (!auth.currentUser) {
    try {
      await signInAnonymously(auth);
    } catch {
      // Best-effort if offline.
    }
  }
  const uid = auth.currentUser?.uid ?? "demo-judge";
  const nowIso = new Date().toISOString();
  // Security rules cap the work done per request, so write a few docs at a time.
  // Routes go first: a bus is meaningless without its line.
  const writeAll = async (name: string, rows: { id: string }[]) => {
    for (let i = 0; i < rows.length; i += 4) {
      const chunk = writeBatch(db);
      for (const row of rows.slice(i, i + 4)) {
        chunk.set(doc(db, name, row.id), row);
      }
      await chunk.commit();
    }
  };
  await writeAll("routes", SEED_ROUTES);
  await writeAll("buses", createSeedBuses(nowIso));
  await writeAll("chargingDepots", createSeedDepots(nowIso));

  const batch = writeBatch(db);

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
  seedFailure = null;
}

/**
 * Seeds Firestore once if `buses`, `chargingDepots`, or `routes` are empty.
 * Also upgrades databases seeded before a line or bus field existed.
 */
export async function seedIfEmpty(): Promise<void> {
  if (!auth.currentUser) return;
  if (seedInFlight) return seedInFlight;
  if (seedFailure) throw seedFailure;

  seedInFlight = (async () => {
    try {
      const [busesSnap, depotsSnap, routesSnap, demoTripSnap] =
        await Promise.all([
          getDocs(query(collection(db, "buses"), limit(20))),
          getDocs(query(collection(db, "chargingDepots"), limit(10))),
          getDocs(collection(db, "routes")),
          getDoc(doc(db, "sharedTrips", "demo-trip-01")),
        ]);

      const firstBus = busesSnap.docs[0]?.data() as
        | Partial<BusTelemetry>
        | undefined;
      const missingCoreBuses = ["EV-1-01", "RED-1-01", "GRN-1-01"].some(
        (id) => !busesSnap.docs.some((d) => d.id === id)
      );
      const invalidOrMissingRoute = SEED_ROUTES.some((seedRoute) => {
        const stored = routesSnap.docs
          .find((d) => d.id === seedRoute.id)
          ?.data() as Partial<TransitRoute> | undefined;
        if (!stored) return true;
        if (
          !Array.isArray(stored.polyline) ||
          stored.polyline.length < 2 ||
          Array.isArray(stored.polyline[0])
        ) {
          return true;
        }
        if (
          !Array.isArray(stored.stops) ||
          stored.stops.length < 2 ||
          stored.stops.some(
            (s) => !Number.isFinite(s?.lat) || !Number.isFinite(s?.lng)
          )
        ) {
          return true;
        }
        return false;
      });
      const needsUpgrade =
        !firstBus ||
        !Number.isFinite(firstBus.lat) ||
        !Number.isFinite(firstBus.lng) ||
        typeof firstBus.womenSeatsAvailable !== "number" ||
        typeof firstBus.trafficAhead !== "string" ||
        missingCoreBuses ||
        invalidOrMissingRoute ||
        !demoTripSnap.exists();

      if (busesSnap.empty || depotsSnap.empty || routesSnap.empty || needsUpgrade) {
        await resetDemoFirestore();
      }
    } catch (err) {
      const denied = (err as { code?: string }).code === "permission-denied";
      seedFailure = new Error(
        denied
          ? "Red Line and Green Line buses are not in the database yet. Publish the updated firestore.rules, then use Reset demo data on the Depot screen."
          : err instanceof Error
            ? err.message
            : "Seed error"
      );
      throw seedFailure;
    } finally {
      seedInFlight = null;
    }
  })();

  return seedInFlight;
}
