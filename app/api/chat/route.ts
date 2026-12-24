import { GoogleGenAI } from "@google/genai";
import { KARACHI_BRT_CORRIDORS } from "@/lib/brtConstructionData";
import { getLine } from "@/lib/lines";
import {
  locationOfStop,
  planSmartJourney,
  readTripFromText,
} from "@/lib/routePlanner";
import { SEED_ROUTES } from "@/lib/seedData";
import type {
  BusTelemetry,
  ChargingDepot,
  CommuterPerksContext,
  CopilotChatRequest,
  JourneyPlan,
  RouteId,
  TransitRoute,
  UserLocation,
} from "@/types/transit";

const MODEL_ID = "gemini-4-hydrogen" as const;
const DEFAULT_GCP_PROJECT = "codestorm-brt-khi-26";
const DEFAULT_GCP_LOCATION = "global";
const LLM_TIMEOUT_MS = 8000;

function withTimeout<T>(promise: Promise<T>, ms = LLM_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Upstream model timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function isRomanUrdu(query: string): boolean {
  return /\b(kaise|jana|jaun|jaoon|kahan|kitna|kitni|kab|kiraya|khali|mein|hai|hain|hogi|hoga|pakrun|pakroon|kaunsi|konsi|se|say|aur|kya|bata|batayein|jagah|waqt|mera|meri|bus\s+mein)\b/i.test(
    query
  );
}

function buildDeterministicFallbackReply(input: {
  userQuery: string;
  buses: BusTelemetry[];
  routes: TransitRoute[];
  chargingDepots: ChargingDepot[];
  commuterPerks?: CommuterPerksContext;
  userLocation?: UserLocation | null;
  journey?: JourneyPlan | null;
}): string {
  const { userQuery, buses, chargingDepots, commuterPerks, userLocation } =
    input;
  const routes = input.routes.length > 0 ? input.routes : SEED_ROUTES;
  const urdu = isRomanUrdu(userQuery);
  const q = userQuery.toLowerCase();

  // 1. Resolve journey plan from payload or directly from query text.
  let plan: JourneyPlan | null = input.journey ?? null;
  if (!plan) {
    const parsed = readTripFromText(userQuery, routes);
    const start = parsed.originName
      ? locationOfStop(parsed.originName, routes)
      : userLocation ?? null;
    if (parsed.destinationName && start) {
      plan =
        planSmartJourney({
          origin: start,
          destinationName: parsed.destinationName,
          routes,
          buses,
        }).plans[0] ?? null;
    }
  }

  const asksDirections =
    Boolean(plan) &&
    /(kaise|jana|jaun|jaoon|pakrun|route|get to|how do i|directions|from | se |transfer|change)/i.test(
      userQuery
    );

  if (plan && asksDirections) {
    const [leg1, leg2] = plan.legs;
    const lines: string[] = [];
    if (urdu) {
      lines.push(
        `${plan.origin.label} se ${plan.destinationName} ke liye ${plan.walkToStop.boardingStop.name} stop (${plan.walkToStop.distanceMeters}m, ~${plan.walkToStop.walkMins} min paidal) jayein.`
      );
      if (leg1) {
        lines.push(
          `${leg1.routeId} (${leg1.lineName}, headsign ${leg1.headsign}) pakrein — ${leg1.waitMins} min ${leg1.etaSource === "live" ? "live" : "estimate"} wait — aur ${leg1.dropStop.name} utrein (${leg1.stopsToRide} stops).`
        );
      }
      if (plan.transfer && leg2) {
        lines.push(
          `Transfer: ${plan.transfer.fromStop.name} se ${leg2.routeId} (${leg2.lineName} -> ${leg2.headsign}) pakrein aur ${leg2.dropStop.name} utrein.${plan.transfer.isLongLink ? " Lines milti nahi, darmiyan mein rickshaw le sakte hain." : ""}`
        );
      }
      lines.push(
        `Kul waqt ~${plan.totalMins} min | Kiraya Rs. ${plan.combinedFarePkr} (Student 50% off: Rs. ${plan.combinedFarePkr / 2}, Disability pass: Free).`
      );
      if (plan.legs.some((l) => l.isTrialCorridor)) {
        lines.push(
          "Note: RED-1 Red Line abhi trial corridor hai, University Rd par construction jari hai."
        );
      }
    } else {
      lines.push(
        `From ${plan.origin.label} to ${plan.destinationName}: walk ${plan.walkToStop.distanceMeters}m (~${plan.walkToStop.walkMins} min) to ${plan.walkToStop.boardingStop.name}.`
      );
      if (leg1) {
        lines.push(
          `Board ${leg1.routeId} (${leg1.lineName} to ${leg1.headsign}), ${leg1.waitMins} min ${leg1.etaSource === "live" ? "live" : "estimated"} wait, ride ${leg1.stopsToRide} stops to ${leg1.dropStop.name}.`
        );
      }
      if (plan.transfer && leg2) {
        lines.push(
          `Transfer: ${plan.transfer.instruction}. Ride ${leg2.routeId} (${leg2.lineName}) to ${leg2.dropStop.name}.${plan.transfer.isLongLink ? " These lines do not meet; consider a short rickshaw link." : ""}`
        );
      }
      lines.push(
        `Total ~${plan.totalMins} min | Through fare Rs. ${plan.combinedFarePkr} (Student Rs. ${plan.combinedFarePkr / 2}, Disability pass Free).`
      );
      if (plan.legs.some((l) => l.isTrialCorridor)) {
        lines.push(
          "Warning: RED-1 Red Line is a trial corridor with active University Rd construction."
        );
      }
    }
    return lines.slice(0, 6).join("\n");
  }

  // 2. Dec 2026 BRT construction status queries.
  if (
    /(construction|complete|kab|red line|green line|yellow line|jam sadiq|phase 2|municipal park|brt)/i.test(
      q
    ) &&
    !/(bus|seat|women|battery|depot|charger|kiraya|fare)/i.test(q)
  ) {
    const [green, red, yellow] = KARACHI_BRT_CORRIDORS;
    if (urdu) {
      return [
        `Green Line Phase 2 (Numaish-Municipal Park): ${green.completionPct}% complete, target ${green.targetCompletion}. Alert: ${green.trafficAlert}`,
        `Red Line BRT (Malir Halt-University Rd-Numaish): ${red.completionPct}% complete, target ${red.targetCompletion}. Alert: ${red.trafficAlert}`,
        `Yellow Line BRT (Jam Sadiq Bridge 73.9% due Mar 29, 2027): kul corridor ${yellow.completionPct}% complete, target ${yellow.targetCompletion}.`,
      ].join("\n");
    }
    return [
      `Green Line Phase 2 (Numaish-Municipal Park, 1.8 km): ${green.completionPct}% complete, target ${green.targetCompletion}. ${green.trafficAlert}`,
      `Red Line BRT (Malir Halt-Numaish, 26.6 km): ${red.completionPct}% complete, target ${red.targetCompletion}. ${red.trafficAlert}`,
      `Yellow Line BRT (21 km): Jam Sadiq Bridge 73.9% (due Mar 29, 2027), full corridor ${yellow.completionPct}% complete by ${yellow.targetCompletion}.`,
    ].join("\n");
  }

  // 3. Depot power / solar / charging outage queries.
  if (/(depot|mehran|solar|charger|grid|outage|power|k-?electric|ke_grid)/i.test(q)) {
    const depotLines =
      chargingDepots.length > 0
        ? chargingDepots
            .slice(0, 4)
            .map(
              (d) =>
                `${d.name}: ${d.powerSource} (${d.availableChargers}/${d.totalChargers} bays free, Solar ${d.solarReservePct}%)`
            )
        : [
            urdu
              ? "Charging depots ka live data abhi sync ho raha hai."
              : "Charging depot telemetry is currently syncing.",
          ];
    const lowBuses = buses.filter((b) => b.batteryPercent < 25);
    if (lowBuses.length > 0) {
      depotLines.push(
        urdu
          ? `Low battery buses (<25%): ${lowBuses.map((b) => `${b.fleetNumber} (${b.batteryPercent}%)`).join(", ")}.`
          : `Low-battery buses (<25%): ${lowBuses.map((b) => `${b.fleetNumber} (${b.batteryPercent}%)`).join(", ")}.`
      );
    }
    return depotLines.slice(0, 6).join("\n");
  }

  // 4. Perks / fare cap / SMTA fares queries.
  if (/(greenmiles|fare cap|perks|discount|points|co2|weekly|kiraya|fare)/i.test(q)) {
    const rides = commuterPerks?.weeklyRideCount ?? 8;
    const pts = commuterPerks?.greenPoints ?? 145;
    const co2 = commuterPerks?.co2SavedKg ?? 11.2;
    const left = Math.max(0, 10 - rides);
    if (urdu) {
      return [
        "Official SMTA EV Kiraya: 15 km tak Rs. 80 aur 15 km se zyada Rs. 120 (Cash, QR Wallet ya Breeze Card).",
        "Concessions: Students 50% off (Rs. 40/60) aur Disability pass par free safar (conductor card check karta hai).",
        `GreenMiles Weekly Cap: ${rides}/10 rides mukammal (${left === 0 ? "50% reward unlock hai!" : `${left} aur rides par reward unlock hoga`}).`,
        `Aapke ${pts} GreenPoints aur ${co2} kg CO2 bach chuki hai.`,
      ].join("\n");
    }
    return [
      "Official SMTA EV Fares: Rs. 80 up to 15 km and Rs. 120 above 15 km via Cash, QR Wallet, or Breeze Card.",
      "Concessions: Students pay 50% (Rs. 40/60) and disability pass holders ride free after conductor verification.",
      `GreenMiles Weekly Cap: ${rides}/10 rides completed (${left === 0 ? "weekly loyalty reward unlocked!" : `${left} more rides to unlock`}).`,
      `Balance: ${pts} GreenPoints and ${co2} kg CO2 saved.`,
    ].join("\n");
  }

  // 5. Live bus seat count, women's seats, battery, and traffic status.
  const matchedRouteIds: RouteId[] = [];
  if (/\bev-?1\b|clifton|karsaz|ftc|nursery|drigh/i.test(q))
    matchedRouteIds.push("EV-1");
  if (/\bev-?3\b|gulshan|pib|check post/i.test(q)) matchedRouteIds.push("EV-3");
  if (/\bred-?1\b|red line|mosamiyat|urdu uni|malir halt/i.test(q))
    matchedRouteIds.push("RED-1");
  if (/\bgrn-?1\b|green line|surjani|nazimabad|nagan|up more/i.test(q))
    matchedRouteIds.push("GRN-1");

  const relevantBuses = (
    matchedRouteIds.length > 0
      ? buses.filter((b) => matchedRouteIds.includes(b.routeId))
      : buses
  )
    .slice()
    .sort((a, b) => a.etaMinutes - b.etaMinutes)
    .slice(0, 4);

  if (relevantBuses.length === 0) {
    return urdu
      ? "Is waqt live bus telemetry sync ho rahi hai. Kiraya 15 km tak Rs. 80 aur 15 km se zyada Rs. 120 hai. Safar plan karne ke liye Use my live location tap karein."
      : "Live bus telemetry is syncing now. Standard SMTA fares are Rs. 80 (<=15 km) and Rs. 120 (>15 km). Tap Use my live location in the trip planner for step-by-step routing.";
  }

  const lines = relevantBuses.map((b) => {
    const seatsFree = Math.max(0, 40 - b.passengerCount);
    const delay = (b.delayMins ?? 0) > 0 ? `, +${b.delayMins}m traffic` : "";
    if (urdu) {
      return `${b.fleetNumber} (${b.routeId}): ${b.passengerCount}/${b.capacity} sawar (${seatsFree} seats, ${b.womenSeatsAvailable ?? 0}/12 women seats khali), battery ${b.batteryPercent}%, next ${b.nextStopName} ${b.etaMinutes} min${delay}.`;
    }
    return `${b.fleetNumber} (${b.routeId}): ${b.passengerCount}/${b.capacity} onboard (${seatsFree} seats free, ${b.womenSeatsAvailable ?? 0}/12 women's seats), battery ${b.batteryPercent}%, next ${b.nextStopName} in ${b.etaMinutes} min${delay}.`;
  });

  lines.push(
    urdu
      ? "Kiraya: 15 km tak Rs. 80, >15 km Rs. 120 (Student 50% off, Disability pass free)."
      : "Fares: Rs. 80 (<=15 km) / Rs. 120 (>15 km), Student 50% off, Disability pass free."
  );

  return lines.slice(0, 6).join("\n");
}

function compactJourney(journey: JourneyPlan) {
  return {
    from: journey.origin.label,
    to: journey.destinationName,
    walkToFirstStop: {
      stop: journey.walkToStop.boardingStop.name,
      meters: journey.walkToStop.distanceMeters,
      mins: journey.walkToStop.walkMins,
    },
    buses: journey.legs.map((leg) => ({
      board: leg.routeId,
      line: leg.lineName,
      headsign: leg.headsign,
      getOnAt: leg.boardStop.name,
      getOffAt: leg.dropStop.name,
      stopsToRide: leg.stopsToRide,
      waitMins: leg.waitMins,
      waitIs: leg.etaSource,
      rideMins: leg.rideMins,
      trialCorridor: leg.isTrialCorridor,
    })),
    transfer: journey.transfer
      ? {
          instruction: journey.transfer.instruction,
          walkMeters: journey.transfer.walkMeters,
          longWalkOrRickshaw: journey.transfer.isLongLink,
        }
      : null,
    totalMins: journey.totalMins,
    farePkr: journey.combinedFarePkr,
    savedByUnifiedPassPkr: journey.transferSavingsPkr,
  };
}

function buildSystemInstruction(
  buses: BusTelemetry[],
  routes: TransitRoute[],
  chargingDepots: ChargingDepot[],
  commuterPerks?: CommuterPerksContext,
  userLocation?: UserLocation | null,
  journey?: JourneyPlan | null
): string {
  const compactContext = {
    routes: routes.map((r) => ({
      id: r.id,
      name: r.name,
      boardColor: getLine(r.id).lineName,
      serviceStatus: getLine(r.id).serviceStatus,
      origin: r.origin,
      destination: r.destination,
      totalDistanceKm: r.totalDistanceKm,
      fareTiersPkr: { upTo15Km: r.baseFarePkr, over15Km: r.extendedFarePkr },
      headwayMinutes: r.headwayMinutes,
      detourNotice: r.detourNotice ?? null,
      stops: (r.stops ?? []).map((s) => ({
        name: s.name,
        kmFromOrigin: s.kmFromOrigin,
        changeHereFor: s.interchangeWith ?? [],
      })),
    })),
    buses: buses.map((b) => ({
      id: b.id,
      fleetNumber: b.fleetNumber,
      routeId: b.routeId,
      activeStatus: b.activeStatus,
      crowdStatus: b.crowdStatus,
      passengerCount: b.passengerCount,
      capacity: b.capacity,
      seatedAvailable: Math.max(0, 40 - b.passengerCount),
      womenSeatsAvailable: b.womenSeatsAvailable ?? 0,
      trafficAhead: b.trafficAhead ?? "clear",
      delayMins: b.delayMins ?? 0,
      batteryPercent: b.batteryPercent,
      estimatedRangeKm: b.estimatedRangeKm,
      isHybridFallback: Boolean(b.isHybridFallback),
      nextStopName: b.nextStopName,
      etaMinutes: b.etaMinutes,
      speedKmh: b.speedKmh,
    })),
    chargingDepots: chargingDepots.map((d) => ({
      id: d.id,
      name: d.name,
      totalChargers: d.totalChargers,
      availableChargers: d.availableChargers,
      powerSource: d.powerSource,
      gridVoltageKv: d.gridVoltageKv,
      solarReservePct: d.solarReservePct,
      loadSheddingWindow: d.loadSheddingWindow ?? null,
    })),
    commuterPerks: commuterPerks ?? {
      weeklyRideCount: 8,
      greenPoints: 145,
      co2SavedKg: 11.2,
      fareCapUnlocked: false,
    },
    brtConstructionDec2026: KARACHI_BRT_CORRIDORS,
    userLocation: userLocation
      ? { near: userLocation.label, source: userLocation.source }
      : null,
    journeyPlan: journey ? compactJourney(journey) : null,
  };

  return [
    "You are the Karachi Peoples Bus Service EV Copilot for CodeStorm BRT Karachi.",
    "Write plain text without Markdown, in at most six short lines. Answer commuter and operations questions concisely and accurately in Roman Urdu or English, matching the language of the user's query.",
    "Domain facts you must respect:",
    "- Lines: EV-1 emerald board (Malir Cantt - Dolmen Mall Clifton), EV-3 violet board (Malir Cantt Check Post 5 - Numaish), RED-1 Red Line red board (Malir Halt - Numaish, a trial corridor still under construction), GRN-1 Green Line cyan board (Surjani - Numaish).",
    "- journeyPlan is worked out by the app's trip planner. When it is present and the user asks how to travel, follow it exactly: where they are, the stop to walk to and how far, the board colour and headsign to catch, where to get off, the transfer instruction, the next board to catch, total minutes and fare. Never invent another route, stop or arrival time.",
    "- If waitIs is timetable, say the time is an estimate. If trialCorridor is true, warn that Red Line service is a trial. If longWalkOrRickshaw is true, say the lines do not meet and suggest a rickshaw for that part.",
    "- If the user asks for directions and journeyPlan is null, ask where they are starting from or suggest tapping Use my location.",
    "- Concessions: students pay 50%, riders with a disability travel free, both checked by the conductor.",
    "- Official SMTA EV Fares: Rs. 80 for trips <= 15 km, and Rs. 120 for trips > 15 km.",
    "- Payment methods: Cash, QR_Wallet, and Breeze_Card_Tap (Green Line Breeze Card bridge, especially at Numaish transfer).",
    "- Bus capacity is 60 (40 seated + 20 standing, including 12 reserved women seats). Crowd status: <40 seats_available, 40-57 standing, >=58 full.",
    "- GreenMiles & Weekly Fare Cap: After 10 rides in a week, Ride #11+ unlocks 50% Student/Regular Loyalty Discount plus off-peak GreenPoints and CO2 savings.",
    "- Use ONLY the live telemetry & verified Dec 2026 BRT Construction JSON below for exact bus locations, passengerCount, womenSeatsAvailable, trafficAhead/delayMins, loyalty perks, Mehran/Solar Depot powerSource, and Green/Red/Yellow Line BRT progress.",
    `LIVE_TRANSIT_CONTEXT_JSON=${JSON.stringify(compactContext)}`,
  ].join("\n");
}

async function generateWithGeminiApiKey(
  apiKey: string,
  userQuery: string,
  systemInstruction: string
) {
  const ai = new GoogleGenAI({ vertexai: false, apiKey });
  return withTimeout(
    ai.models.generateContent({
      model: MODEL_ID,
      contents: userQuery,
      config: { systemInstruction },
    })
  );
}

export async function POST(request: Request) {
  let body: Partial<CopilotChatRequest> = {};
  try {
    body = (await request.json()) as Partial<CopilotChatRequest>;
  } catch {
    return Response.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const userQuery =
    typeof body.userQuery === "string" ? body.userQuery.trim() : "";

  if (!userQuery) {
    return Response.json(
      { error: "userQuery is required and must be a non-empty string." },
      { status: 400 }
    );
  }

  const buses = Array.isArray(body.buses) ? body.buses : [];
  const routes = Array.isArray(body.routes) ? body.routes : [];
  const chargingDepots = Array.isArray(body.chargingDepots)
    ? body.chargingDepots
    : [];

  const fallbackResponse = () =>
    Response.json({
      reply: buildDeterministicFallbackReply({
        userQuery,
        buses,
        routes,
        chargingDepots,
        commuterPerks: body.commuterPerks,
        userLocation: body.userLocation,
        journey: body.journey,
      }),
      model: MODEL_ID,
      provider: "deterministic_fallback",
      timestamp: new Date().toISOString(),
    });

  try {
    const systemInstruction = buildSystemInstruction(
      buses,
      routes,
      chargingDepots,
      body.commuterPerks,
      body.userLocation,
      body.journey
    );
    const useVertexAi = process.env.GOOGLE_GENAI_USE_VERTEXAI === "true";
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (useVertexAi) {
      const project =
        process.env.GOOGLE_CLOUD_PROJECT?.trim() || DEFAULT_GCP_PROJECT;
      const location =
        process.env.GOOGLE_CLOUD_LOCATION?.trim() || DEFAULT_GCP_LOCATION;

      try {
        const vertexAi = new GoogleGenAI({
          vertexai: true,
          project,
          location,
        });
        const response = await withTimeout(
          vertexAi.models.generateContent({
            model: MODEL_ID,
            contents: userQuery,
            config: { systemInstruction },
          })
        );

        const text = response.text?.trim();
        if (text) {
          return Response.json({
            reply: text,
            model: MODEL_ID,
            provider: "vertexai",
            timestamp: new Date().toISOString(),
          });
        }
      } catch {
        // Fall through to Gemini API key or deterministic fallback.
      }

      if (apiKey) {
        try {
          const fallback = await generateWithGeminiApiKey(
            apiKey,
            userQuery,
            systemInstruction
          );
          const text = fallback.text?.trim();
          if (text) {
            return Response.json({
              reply: text,
              model: MODEL_ID,
              provider: "gemini_api_fallback",
              timestamp: new Date().toISOString(),
            });
          }
        } catch {
          // Fall through to deterministic fallback.
        }
      }

      return fallbackResponse();
    }

    if (!apiKey) {
      return fallbackResponse();
    }

    const response = await generateWithGeminiApiKey(
      apiKey,
      userQuery,
      systemInstruction
    );
    const text = response.text?.trim();
    if (text) {
      return Response.json({
        reply: text,
        model: MODEL_ID,
        provider: "gemini_api",
        timestamp: new Date().toISOString(),
      });
    }

    return fallbackResponse();
  } catch {
    return fallbackResponse();
  }
}
