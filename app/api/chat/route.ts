import { GoogleGenAI } from "@google/genai";
import { KARACHI_BRT_CORRIDORS } from "@/lib/brtConstructionData";
import type {
  BusTelemetry,
  ChargingDepot,
  CommuterPerksContext,
  CopilotChatRequest,
  TransitRoute,
} from "@/types/transit";

const MODEL_ID = "gemini-4-hydrogen" as const;
const DEFAULT_GCP_PROJECT = "codestorm-brt-khi-26";
const DEFAULT_GCP_LOCATION = "global";

function buildSystemInstruction(
  buses: BusTelemetry[],
  routes: TransitRoute[],
  chargingDepots: ChargingDepot[],
  commuterPerks?: CommuterPerksContext
): string {
  const compactContext = {
    routes: routes.map((r) => ({
      id: r.id,
      name: r.name,
      origin: r.origin,
      destination: r.destination,
      totalDistanceKm: r.totalDistanceKm,
      fareTiersPkr: { upTo15Km: r.baseFarePkr, over15Km: r.extendedFarePkr },
      headwayMinutes: r.headwayMinutes,
      detourNotice: r.detourNotice ?? null,
      stops: r.stops.map((s) => ({
        name: s.name,
        kmFromOrigin: s.kmFromOrigin,
        isBreezeTransfer: Boolean(s.isBreezeTransfer),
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
  };

  return [
    "You are the Karachi Peoples Bus Service EV Copilot for CodeStorm BRT Karachi.",
    "Answer commuter and operations questions concisely and accurately in Roman Urdu or English, matching the language of the user's query.",
    "Domain facts you must respect:",
    "- Primary demo routes: EV-1 (Malir Cantt - Dolmen Mall Clifton) and EV-3 (Malir Cantt Check Post 5 - Numaish).",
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
  return ai.models.generateContent({
    model: MODEL_ID,
    contents: userQuery,
    config: { systemInstruction },
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<CopilotChatRequest>;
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

    const systemInstruction = buildSystemInstruction(
      buses,
      routes,
      chargingDepots,
      body.commuterPerks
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
        const response = await vertexAi.models.generateContent({
          model: MODEL_ID,
          contents: userQuery,
          config: { systemInstruction },
        });

        return Response.json({
          reply:
            response.text ?? "Maaf kijiye, is waqt jawab generate nahi ho saka.",
          model: MODEL_ID,
          provider: "vertexai",
          timestamp: new Date().toISOString(),
        });
      } catch (vertexError) {
        if (!apiKey) {
          const reason =
            vertexError instanceof Error
              ? vertexError.message
              : "Vertex AI ADC credentials unavailable.";
          return Response.json(
            {
              error: `Vertex AI failed (${reason}) and GEMINI_API_KEY is not configured for fallback.`,
            },
            { status: 503 }
          );
        }

        const fallbackResponse = await generateWithGeminiApiKey(
          apiKey,
          userQuery,
          systemInstruction
        );
        return Response.json({
          reply:
            fallbackResponse.text ??
            "Maaf kijiye, is waqt jawab generate nahi ho saka.",
          model: MODEL_ID,
          provider: "gemini_api_fallback",
          timestamp: new Date().toISOString(),
        });
      }
    }

    if (!apiKey) {
      return Response.json(
        {
          error:
            "GEMINI_API_KEY is not configured in .env.local (and GOOGLE_GENAI_USE_VERTEXAI is not enabled).",
        },
        { status: 503 }
      );
    }

    const response = await generateWithGeminiApiKey(
      apiKey,
      userQuery,
      systemInstruction
    );

    return Response.json({
      reply: response.text ?? "Maaf kijiye, is waqt jawab generate nahi ho saka.",
      model: MODEL_ID,
      provider: "gemini_api",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to generate copilot reply.";
    return Response.json({ error: message }, { status: 500 });
  }
}
