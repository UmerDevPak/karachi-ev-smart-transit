import { calculateSmtaFarePkr, getDistanceKm } from "@/lib/haversine";
import { getLine, headsignFor } from "@/lib/lines";
import type {
  BusTelemetry,
  JourneyPlan,
  JourneyRideLeg,
  JourneyTransfer,
  PassengerCategory,
  RouteStop,
  TicketFarePKR,
  TransitRoute,
  UserLocation,
} from "@/types/transit";

/** Average speed including stops, used for ride times and live arrivals. */
const AVERAGE_KMH = 22;
const WALK_METERS_PER_MIN = 80;
/** Streets are longer than the straight line between two points. */
const WALK_DETOUR = 1.25;
const TRANSFER_MAX_METERS = 400;
/** Lines such as EV-1 and Green Line never meet, so a longer gap is allowed. */
const LONG_LINK_MAX_METERS = 3000;

const TRANSFER_PENALTY_MINS = 5;
const LONG_LINK_PENALTY_MINS = 10;
/** Prefer lines that are really running over the Red Line trial corridor. */
const TRIAL_PENALTY_MINS = 8;

type Direction = 1 | -1;

/** Pins for demos where indoor GPS is weak. */
export const GPS_PRESETS: readonly UserLocation[] = [
  { label: "DHA / Clifton", lat: 24.8052, lng: 67.0318, source: "simulated" },
  { label: "KU Mosamiyat", lat: 24.9362, lng: 67.1352, source: "simulated" },
  { label: "Nazimabad", lat: 24.9188, lng: 67.0333, source: "simulated" },
];

function metersBetween(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  return Math.round(getDistanceKm(a.lat, a.lng, b.lat, b.lng) * 1000);
}

export function walkMinutes(meters: number): number {
  return meters < 30
    ? 0
    : Math.ceil((meters * WALK_DETOUR) / WALK_METERS_PER_MIN);
}

const kmToMins = (km: number) => (km / AVERAGE_KMH) * 60;

export interface NearbyStop {
  route: TransitRoute;
  stop: RouteStop;
  index: number;
  distanceMeters: number;
}

/** Every stop on every line, nearest first. */
export function rankNearbyStops(
  location: { lat: number; lng: number },
  routes: TransitRoute[]
): NearbyStop[] {
  return (routes ?? [])
    .flatMap((route) =>
      (route.stops ?? []).map((stop, index) => ({
        route,
        stop,
        index,
        distanceMeters: metersBetween(location, stop),
      }))
    )
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
}

/** Position along the line in km, interpolated between the last and next stop. */
function busKm(bus: BusTelemetry, route: TransitRoute): number {
  const last = route.stops.length - 1;
  const at = Math.min(Math.max(bus.currentStopIndex, 0), last);
  const next = Math.min(Math.max(at + (bus.direction ?? 1), 0), last);
  const from = route.stops[at];
  const to = route.stops[next];
  const done = getDistanceKm(from.lat, from.lng, bus.lat, bus.lng);
  const left = getDistanceKm(bus.lat, bus.lng, to.lat, to.lng);
  const share = done + left > 0 ? done / (done + left) : 0;
  return from.kmFromOrigin + (to.kmFromOrigin - from.kmFromOrigin) * share;
}

/**
 * Minutes until this bus next passes a stop in the wanted direction, no earlier
 * than `notBefore`. Buses shuttle between the two ends of the line.
 */
export function minutesUntilBus(
  bus: BusTelemetry,
  route: TransitRoute,
  stopIndex: number,
  direction: Direction,
  notBefore = 0
): number {
  const stops = route.stops ?? [];
  if (stops.length < 2 || !stops[stopIndex]) {
    return notBefore + (route.headwayMinutes || 10);
  }
  const length = stops[stops.length - 1].kmFromOrigin;
  const lap = 2 * length;
  const lapMins = kmToMins(lap);
  if (!(length > 0) || !Number.isFinite(lapMins) || lapMins <= 0) {
    return notBefore + (route.headwayMinutes || 10);
  }
  const phase = (km: number, dir: Direction) => (dir === 1 ? km : lap - km);
  const gap =
    phase(stops[stopIndex].kmFromOrigin, direction) -
    phase(busKm(bus, route), bus.direction === -1 ? -1 : 1);
  let mins = kmToMins(((gap % lap) + lap) % lap) + (bus.delayMins ?? 0);
  if (!Number.isFinite(mins)) {
    return notBefore + (route.headwayMinutes || 10);
  }
  if (mins < notBefore) {
    const laps = Math.max(1, Math.ceil((notBefore - mins) / lapMins));
    mins += laps * lapMins;
  }
  return mins;
}

interface Arrival {
  mins: number;
  source: "live" | "timetable";
  bus?: BusTelemetry;
}

export function nextArrival(
  route: TransitRoute,
  buses: BusTelemetry[],
  stopIndex: number,
  direction: Direction,
  notBefore = 0
): Arrival {
  const running = buses
    .filter(
      (b) =>
        b.routeId === route.id &&
        b.activeStatus !== "maintenance" &&
        !b.assignedDepotId
    )
    .map((bus) => ({
      bus,
      mins: minutesUntilBus(bus, route, stopIndex, direction, notBefore),
    }))
    .sort((a, b) => a.mins - b.mins);

  // Take the first bus with room; a full one only if nothing else is tracked.
  const pick = running.find((r) => r.bus.crowdStatus !== "full") ?? running[0];
  // Only a few buses are tracked. When the next one is far off, an untracked
  // bus will come first, so quote the line's headway instead.
  if (pick && pick.mins - notBefore <= route.headwayMinutes * 2) {
    return { mins: pick.mins, source: "live", bus: pick.bus };
  }
  return { mins: notBefore + route.headwayMinutes, source: "timetable" };
}

function buildLeg(
  route: TransitRoute,
  buses: BusTelemetry[],
  from: number,
  to: number,
  readyAt: number
): { leg: JourneyRideLeg; endsAt: number } {
  const direction: Direction = to > from ? 1 : -1;
  const line = getLine(route.id);
  const arrival = nextArrival(route, buses, from, direction, readyAt);
  const between = route.stops.slice(Math.min(from, to), Math.max(from, to) + 1);
  const stops = direction === 1 ? between : between.reverse();
  const distanceKm =
    Math.round(
      Math.abs(route.stops[to].kmFromOrigin - route.stops[from].kmFromOrigin) *
        10
    ) / 10;
  const waitMins = Math.max(0, Math.round(arrival.mins - readyAt));
  const rideMins = Math.max(1, Math.round(kmToMins(distanceKm)));

  return {
    leg: {
      routeId: route.id,
      lineName: line.lineName,
      lineColor: line.lineColor,
      headsign: headsignFor(route, direction),
      boardStop: route.stops[from],
      dropStop: route.stops[to],
      stops,
      stopsToRide: stops.length - 1,
      distanceKm,
      waitMins,
      rideMins,
      etaSource: arrival.source,
      ...(arrival.bus
        ? {
            busId: arrival.bus.id,
            busPassengerCount: arrival.bus.passengerCount,
          }
        : {}),
      isTrialCorridor: line.serviceStatus === "trial_corridor",
    },
    endsAt: readyAt + waitMins + rideMins,
  };
}

function finishPlan(
  origin: UserLocation,
  destinationName: string,
  access: NearbyStop,
  legs: JourneyRideLeg[],
  totalMins: number,
  transfer?: JourneyTransfer
): JourneyPlan {
  const rideDistanceKm =
    Math.round(legs.reduce((sum, l) => sum + l.distanceKm, 0) * 10) / 10;
  const separateFarePkr = legs.reduce(
    (sum, l) => sum + calculateSmtaFarePkr(l.distanceKm),
    0
  );
  const combinedFarePkr = calculateSmtaFarePkr(rideDistanceKm);
  return {
    id: legs
      .map((l) => `${l.routeId}:${l.boardStop.id}:${l.dropStop.id}`)
      .join("|"),
    kind: transfer ? "transfer" : "direct",
    origin,
    destinationName,
    walkToStop: {
      distanceMeters: access.distanceMeters,
      walkMins: walkMinutes(access.distanceMeters),
      boardingStop: access.stop,
    },
    legs,
    ...(transfer ? { transfer } : {}),
    totalMins,
    rideDistanceKm,
    separateFarePkr,
    combinedFarePkr,
    transferSavingsPkr: Math.max(0, separateFarePkr - combinedFarePkr),
  };
}

export interface JourneyResult {
  /** Best plan first. Empty when no trip is needed or none was found. */
  plans: JourneyPlan[];
  nearest: NearbyStop | null;
  alreadyThere: boolean;
}

/**
 * Finds the best one-bus trip and, where that is not possible, the best trip
 * with one change of bus. Same inputs always give the same answer.
 */
export function planSmartJourney(input: {
  origin: UserLocation;
  destinationName: string;
  routes: TransitRoute[];
  buses: BusTelemetry[];
}): JourneyResult {
  const { origin, destinationName, buses } = input;
  const routes = input.routes.filter((r) => r.isActive && r.stops.length > 1);
  const nearby = rankNearbyStops(origin, routes);
  const nearest = nearby[0] ?? null;
  if (!nearest) return { plans: [], nearest: null, alreadyThere: false };
  if (nearest.stop.name === destinationName) {
    return { plans: [], nearest, alreadyThere: true };
  }

  // The nearest stop, plus others close enough to be worth the extra steps.
  // One entry per line, since a line's nearest stop is the one to use.
  const reach = nearest.distanceMeters + TRANSFER_MAX_METERS;
  const access = nearby.filter(
    (n, i) =>
      n.distanceMeters <= reach &&
      nearby.findIndex((m) => m.route.id === n.route.id) === i
  );
  const targets = routes.flatMap((route) => {
    const index = route.stops.findIndex((s) => s.name === destinationName);
    return index === -1 ? [] : [{ route, index }];
  });

  const found: { plan: JourneyPlan; cost: number }[] = [];
  const trialCost = (legs: JourneyRideLeg[]) =>
    legs.some((l) => l.isTrialCorridor) ? TRIAL_PENALTY_MINS : 0;

  for (const start of access) {
    const walkMins = walkMinutes(start.distanceMeters);
    for (const target of targets) {
      if (start.route.id === target.route.id) {
        if (start.index === target.index) continue;
        const { leg, endsAt } = buildLeg(
          start.route,
          buses,
          start.index,
          target.index,
          walkMins
        );
        found.push({
          plan: finishPlan(origin, destinationName, start, [leg], endsAt),
          cost: endsAt + trialCost([leg]),
        });
        continue;
      }

      let best: { plan: JourneyPlan; cost: number } | null = null;
      start.route.stops.forEach((off, offIndex) => {
        // Never ride to the destination, or past it, only to change buses.
        if (offIndex === start.index || off.name === destinationName) return;
        target.route.stops.forEach((on, onIndex) => {
          if (onIndex === target.index || on.name === start.stop.name) return;
          const walkMeters = off.name === on.name ? 0 : metersBetween(off, on);
          if (walkMeters > LONG_LINK_MAX_METERS) return;
          const isLongLink = walkMeters > TRANSFER_MAX_METERS;

          const first = buildLeg(
            start.route,
            buses,
            start.index,
            offIndex,
            walkMins
          );
          const linkMins = walkMinutes(walkMeters);
          const second = buildLeg(
            target.route,
            buses,
            onIndex,
            target.index,
            first.endsAt + linkMins
          );
          const legs = [first.leg, second.leg];
          const cost =
            second.endsAt +
            TRANSFER_PENALTY_MINS +
            (isLongLink ? LONG_LINK_PENALTY_MINS : 0) +
            trialCost(legs);
          if (best && best.cost <= cost) return;

          best = {
            cost,
            plan: finishPlan(
              origin,
              destinationName,
              start,
              legs,
              second.endsAt,
              {
                fromStop: off,
                toStop: on,
                walkMeters,
                walkMins: linkMins,
                isLongLink,
                instruction: `Drop at ${off.name} • ${
                  walkMeters === 0
                    ? "Change"
                    : `Walk ${walkMeters}m${on.name === off.name ? "" : ` to ${on.name}`}`
                } to ${second.leg.lineName} platform • Next ${
                  target.route.id
                } arrives in ${second.leg.waitMins} mins`,
              }
            ),
          };
        });
      });
      if (best) found.push(best);
    }
  }

  // A one-bus trip always leads; after that, quickest first.
  found.sort((a, b) => {
    const direct = a.plan.legs.length - b.plan.legs.length;
    return direct !== 0 ? direct : a.cost - b.cost;
  });
  return {
    plans: found.slice(0, 3).map((f) => f.plan),
    nearest,
    alreadyThere: false,
  };
}

export function applyConcession(
  farePkr: 80 | 120,
  category: PassengerCategory
): { payPkr: TicketFarePKR; subsidyPkr: number } {
  if (category === "disabled") return { payPkr: 0, subsidyPkr: farePkr };
  if (category === "student") {
    const half = (farePkr / 2) as 40 | 60;
    return { payPkr: half, subsidyPkr: half };
  }
  return { payPkr: farePkr, subsidyPkr: 0 };
}

/** Unique stop names across all lines, in alphabetical order. */
export function listStopNames(routes: TransitRoute[]): string[] {
  return [
    ...new Set((routes ?? []).flatMap((r) => (r.stops ?? []).map((s) => s.name))),
  ].sort((a, b) => a.localeCompare(b));
}

/** What riders type, mapped to the stop name it means. */
const ALIASES: readonly [RegExp, string][] = [
  [/\b(dolmen|clifton|dha|defen[cs]e|sea ?view)\b/i, "Dolmen Mall Clifton"],
  [
    /\b(mosamiyat|mausamiyat|ku|karachi uni(versity)?|ned)\b/i,
    "Mosamiyat (KU)",
  ],
  [/\burdu uni(versity)?\b/i, "Urdu University"],
  [/\b(surjani|abdullah chowk)\b/i, "Abdullah Chowk (Surjani)"],
  [/\bnagan\b/i, "Nagan Chowrangi"],
  [/\b(up more|up mor|u\.?p\.? morr?)\b/i, "UP More"],
  [/\b(north )?nazimabad\b/i, "Nazimabad"],
  [/\bpatel ?para\b/i, "Patel Para"],
  [/\bguru ?mandir\b/i, "Gurumandir"],
  [/\bnumaish\b/i, "Numaish"],
  [/\b(jail chowrangi|jail road)\b/i, "Jail Chowrangi"],
  [/\bhass?an sq(uare)?\b/i, "Hasan Square"],
  [/\bnipa\b/i, "NIPA"],
  [/\bsafoora\b/i, "Safoora Chowrangi"],
  [/\bgulshan( chowrangi)?\b/i, "Gulshan Chowrangi"],
  [/\bpib\b/i, "PIB Colony"],
  [/\bcheck ?post( 5)?\b/i, "Malir Cantt Check Post 5"],
  [/\bmalir halt\b/i, "Malir Halt"],
  [/\bmalir cantt?(?! check)\b/i, "Malir Cantt"],
  [/\btank chowk\b/i, "Tank Chowk"],
  [/\bmodel colony\b/i, "Model Colony"],
  [/\b(airport|colony gate)\b/i, "Airport / Colony Gate"],
  [/\bdrigh( road)?\b/i, "Drigh Road"],
  [/\bkarsaz\b/i, "Karsaz"],
  [/\bnursery\b/i, "Nursery"],
  [/\bftc\b/i, "FTC"],
  [/\bmetropole\b/i, "Metropole"],
];

/**
 * Reads origin and destination from a chat message such as
 * "Numaish se Clifton jana hai" or "how do I get to NIPA from FTC".
 */
export function readTripFromText(
  text: string,
  routes: TransitRoute[]
): { originName: string | null; destinationName: string | null } {
  const known = new Set(listStopNames(routes));
  const hits = ALIASES.flatMap(([pattern, name]) => {
    const match = pattern.exec(text);
    return match && known.has(name)
      ? [{ name, start: match.index, end: match.index + match[0].length }]
      : [];
  }).sort((a, b) => a.start - b.start);

  // "X se" in Roman Urdu or "from X" in English marks the origin.
  const origin = hits.find(
    (h) =>
      /^\s+(chowrangi\s+|halt\s+|road\s+)?(se|say)\b/i.test(text.slice(h.end)) ||
      /\bfrom\s+(the\s+)?$/i.test(text.slice(0, h.start))
  );
  const rest = hits.filter((h) => h !== origin);
  if (origin) {
    return {
      originName: origin.name,
      destinationName: rest[0]?.name ?? null,
    };
  }
  if (rest.length >= 2) {
    return { originName: rest[0].name, destinationName: rest[1].name };
  }
  return { originName: null, destinationName: rest[0]?.name ?? null };
}

export function locationOfStop(
  name: string,
  routes: TransitRoute[]
): UserLocation | null {
  for (const route of routes) {
    const stop = route.stops.find((s) => s.name === name);
    if (stop) {
      return { lat: stop.lat, lng: stop.lng, label: name, source: "stop" };
    }
  }
  return null;
}
