import {
  SMTA_FARE_BASE_PKR,
  SMTA_FARE_EXTENDED_PKR,
  SMTA_FARE_THRESHOLD_KM,
  type ChargingDepot,
  type FareAmountPKR,
} from "@/types/transit";

const EARTH_RADIUS_KM = 6371;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Computes great-circle Haversine distance in kilometers between two coordinates.
 */
export function getDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c * 100) / 100;
}

export const haversineKm = getDistanceKm;

export interface RankedDepot {
  depot: ChargingDepot;
  distanceKm: number;
  isSolarBackup: boolean;
  recommended: boolean;
  reason: string;
}

/**
 * Ranks active charging depots from nearest to farthest, filtering out
 * `powerSource === "Offline"` and `availableChargers <= 0`.
 * When a primary KE_Grid depot (such as Mehran Depot) is Offline or full,
 * `Solar_Backup` hubs are prioritized and highlighted automatically.
 */
export function findNearestActiveDepots(
  busLat: number,
  busLng: number,
  depots: ChargingDepot[]
): RankedDepot[] {
  const primaryGridDisrupted = depots.some(
    (d) =>
      (d.id === "mehran-depot" || d.powerSource === "Offline") &&
      (d.powerSource === "Offline" || d.availableChargers <= 0)
  );

  const eligible = depots
    .filter((d) => d.powerSource !== "Offline" && d.availableChargers > 0)
    .map((depot) => {
      const distanceKm = getDistanceKm(busLat, busLng, depot.lat, depot.lng);
      const isSolarBackup = depot.powerSource === "Solar_Backup";
      return {
        depot,
        distanceKm,
        isSolarBackup,
      };
    })
    .sort((a, b) => {
      if (primaryGridDisrupted && a.isSolarBackup !== b.isSolarBackup) {
        return a.isSolarBackup ? -1 : 1;
      }
      return a.distanceKm - b.distanceKm;
    });

  return eligible.map((item, idx) => ({
    depot: item.depot,
    distanceKm: item.distanceKm,
    isSolarBackup: item.isSolarBackup,
    recommended: idx === 0,
    reason:
      primaryGridDisrupted && item.isSolarBackup
        ? "Solar Backup Priority (KE Grid Outage)"
        : idx === 0
          ? "Nearest Active Fast Charger"
          : `${item.depot.availableChargers}/${item.depot.totalChargers} bays free`,
  }));
}

/**
 * Computes official SMTA Karachi EV fare based on journey distance:
 * - Rs. 80 for trips <= 15 km
 * - Rs. 120 for trips > 15 km
 */
export function calculateSmtaFarePkr(distanceKm: number): FareAmountPKR {
  return Math.abs(distanceKm) <= SMTA_FARE_THRESHOLD_KM
    ? SMTA_FARE_BASE_PKR
    : SMTA_FARE_EXTENDED_PKR;
}
