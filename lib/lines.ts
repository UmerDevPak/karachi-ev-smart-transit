import type { BusTelemetry, RouteId, TransitRoute } from "@/types/transit";

export interface LineIdentity {
  id: RouteId;
  /** Name riders use, e.g. "Red Line". */
  lineName: string;
  lineColor: string;
  /** Dark tint of the line colour, used behind LED text. */
  badgeBg: string;
  corridorType: "ev_bus" | "brt";
  serviceStatus: "operational" | "trial_corridor";
  fleetTags: string[];
}

/**
 * Colour identity of every line. Screens read colours from here rather than from
 * Firestore, so a stale document can never repaint a line.
 */
const LINES: Partial<Record<RouteId, LineIdentity>> = {
  "EV-1": {
    id: "EV-1",
    lineName: "EV-1 Emerald",
    lineColor: "#10B981",
    badgeBg: "#04231A",
    corridorType: "ev_bus",
    serviceStatus: "operational",
    fleetTags: ["Electric"],
  },
  "EV-3": {
    id: "EV-3",
    lineName: "EV-3 Violet",
    lineColor: "#8B5CF6",
    badgeBg: "#170E30",
    corridorType: "ev_bus",
    serviceStatus: "operational",
    fleetTags: ["Electric"],
  },
  "RED-1": {
    id: "RED-1",
    lineName: "Red Line",
    lineColor: "#EF4444",
    badgeBg: "#2B0B0E",
    corridorType: "brt",
    serviceStatus: "trial_corridor",
    fleetTags: ["Biogas", "Electric"],
  },
  "GRN-1": {
    id: "GRN-1",
    lineName: "Green Line",
    lineColor: "#06B6D4",
    badgeBg: "#04222A",
    corridorType: "brt",
    serviceStatus: "operational",
    fleetTags: ["Hybrid"],
  },
};

export function getLine(routeId: RouteId): LineIdentity {
  return (
    LINES[routeId] ?? {
      id: routeId,
      lineName: routeId,
      lineColor: "#94A3B8",
      badgeBg: "#141C28",
      corridorType: "ev_bus",
      serviceStatus: "operational",
      fleetTags: ["Electric"],
    }
  );
}

export const LINE_ORDER: readonly RouteId[] = ["EV-1", "EV-3", "RED-1", "GRN-1"];

export function sortRoutes(routes: TransitRoute[]): TransitRoute[] {
  const rank = (id: RouteId) => {
    const i = LINE_ORDER.indexOf(id);
    return i === -1 ? LINE_ORDER.length : i;
  };
  return [...routes].sort((a, b) => rank(a.id) - rank(b.id));
}

/** Buses run back and forth, so the headsign depends on direction of travel. */
export function headsignFor(
  route: TransitRoute | undefined,
  direction: 1 | -1 = 1
): string {
  if (!route) return "";
  return direction === 1 ? route.destination : route.origin;
}

export function busHeadsign(
  bus: BusTelemetry,
  route: TransitRoute | undefined
): string {
  return headsignFor(route, bus.direction ?? 1);
}
