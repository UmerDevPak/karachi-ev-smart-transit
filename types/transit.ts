/**
 * Canonical TypeScript contracts for CodeStorm BRT & Peoples Bus EV Karachi (`codestorm-brt-khi-26`).
 * Single source of truth shared across Commuter, Driver, Conductor, Depot Admin,
 * and Gemini AI Copilot surfaces. Do NOT duplicate or rename fields elsewhere.
 */

export type UserRole = "commuter" | "driver" | "conductor" | "depot_admin";

export type RouteId = "EV-1" | "EV-2" | "EV-3" | "EV-4" | "EV-5";

export type CrowdStatus = "seats_available" | "standing" | "full";

export type BusActiveStatus =
  | "on_route"
  | "charging_needed"
  | "fallback_dispatched"
  | "maintenance";

export type DepotPowerSource = "KE_Grid" | "Solar_Backup" | "Offline";

export type PaymentMethod = "Cash" | "QR_Wallet" | "Breeze_Card_Tap";

export type TrafficLevel = "clear" | "moderate" | "heavy_gridlock";

/**
 * Official SMTA Karachi EV distance-based fare tiers:
 * - Rs. 80 for journeys <= 15 km
 * - Rs. 120 for journeys > 15 km
 */
export type FareAmountPKR = 80 | 120;

export const SMTA_FARE_THRESHOLD_KM = 15 as const;
export const SMTA_FARE_BASE_PKR: FareAmountPKR = 80;
export const SMTA_FARE_EXTENDED_PKR: FareAmountPKR = 120;

export const BUS_MAX_CAPACITY = 60 as const;
export const BUS_SEATED_CAPACITY = 40 as const;
export const BUS_STANDING_CAPACITY = 20 as const;
export const BUS_WOMEN_SEATS_MAX = 12 as const;
export const WEEKLY_FARE_CAP_RIDES = 10 as const;

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string;
  role: UserRole;
  isAnonymous: boolean;
  assignedRouteId?: RouteId;
  assignedBusId?: string;
  breezeCardNumber?: string;
  breezeBalancePkr?: number;
  weeklyRideCount?: number;
  greenPoints?: number;
  co2SavedKg?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface RouteStop {
  id: string;
  name: string;
  urduName?: string;
  lat: number;
  lng: number;
  kmFromOrigin: number;
  isBreezeTransfer?: boolean;
}

/** Firestore rejects nested arrays, so route geometry is a list of maps. */
export interface RoutePoint {
  lat: number;
  lng: number;
}

export interface TransitRoute {
  id: RouteId;
  code: RouteId;
  name: string;
  origin: string;
  destination: string;
  totalDistanceKm: number;
  baseFarePkr: 80;
  extendedFarePkr: 120;
  headwayMinutes: number;
  isActive: boolean;
  colorHex: string;
  stops: RouteStop[];
  polyline: RoutePoint[];
  detourNotice?: string;
}

export interface BusTelemetry {
  id: string;
  fleetNumber: string;
  routeId: RouteId;
  driverUid?: string;
  driverName: string;
  lat: number;
  lng: number;
  headingDeg: number;
  speedKmh: number;
  batteryPercent: number;
  estimatedRangeKm: number;
  crowdStatus: CrowdStatus;
  passengerCount: number;
  capacity: number;
  womenSeatsAvailable: number;
  trafficAhead: TrafficLevel;
  delayMins: number;
  currentStopIndex: number;
  nextStopId: string;
  nextStopName: string;
  etaMinutes: number;
  activeStatus: BusActiveStatus;
  isHybridFallback?: boolean;
  assignedDepotId?: string | null;
  acEnabled: boolean;
  updatedAt: string;
}

export interface ChargingDepot {
  id: string;
  name: string;
  lat: number;
  lng: number;
  totalChargers: number;
  availableChargers: number;
  powerSource: DepotPowerSource;
  gridVoltageKv: number;
  solarReservePct: number;
  activeLoadKw: number;
  loadSheddingWindow?: string;
  updatedAt: string;
}

export interface TicketRecord {
  id: string;
  routeId: RouteId;
  busId: string;
  conductorUid: string;
  passengerUid?: string;
  originStopName: string;
  destinationStopName: string;
  distanceKm: number;
  farePkr: FareAmountPKR;
  paymentMethod: PaymentMethod;
  breezeCardId?: string;
  status: "issued" | "validated" | "synced" | "voided";
  issuedAt: string;
}

export interface BrtCorridorMilestone {
  id: string;
  name: string;
  corridor: string;
  lengthKm: number;
  completionPct: number;
  targetCompletion: string;
  accentColor: "emerald" | "rose" | "amber";
  subMilestones: { label: string; detail: string }[];
  trafficAlert: string;
}

export interface CommuterPerksContext {
  weeklyRideCount: number;
  greenPoints: number;
  co2SavedKg: number;
  fareCapUnlocked: boolean;
}

export type SharedTripStatus =
  | "aboard"
  | "approaching_pickup"
  | "arrived"
  | "picked_up";

export type GuardianReply = "on_my_way" | "waiting_at_stop" | "delayed_3m";

export interface SharedTrip {
  id: string;
  busId: string;
  routeId: RouteId;
  passengerName: string;
  guardianName: string;
  boardingStop: string;
  destinationStop: string;
  destinationStopIndex: number;
  status: SharedTripStatus;
  guardianReply?: GuardianReply;
  createdAt: string;
  updatedAt: string;
}

export interface CopilotChatRequest {
  buses: BusTelemetry[];
  routes: TransitRoute[];
  chargingDepots: ChargingDepot[];
  commuterPerks?: CommuterPerksContext;
  userQuery: string;
}

export interface CopilotChatResponse {
  reply: string;
  model: string;
  provider?: "vertexai" | "gemini_api_fallback" | "gemini_api";
  timestamp: string;
}
