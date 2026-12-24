import { GoogleGenAI } from "@google/genai";
import type {
  BusTelemetry,
  ChargingDepot,
  CopilotChatRequest,
  TransitRoute,
} from "@/types/transit";

const MODEL_ID = "gemini-4-hydrogen" as const;
const DEFAULT_GCP_PROJECT = "codestorm-brt-khi-26";
const DEFAULT_GCP_LOCATION = "global";

function buildSystemInstruction(
  buses: BusTelemetry[],
  routes: TransitRoute[],
  chargingDepots: ChargingDepot[]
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
      batteryPercent: b.batteryPercent,
      estimatedRangeKm: b.estimatedRangeKm,
      isHybridFallback: Boolean(b.isHybridFallback),
      nextStopName: b.nextStopName,
      etaMinutes: b.etaMinutes,
      passengerCount: b.passengerCount,
      capacity: b.capacity,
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
  };

  return [
    "You are the Karachi Peoples Bus Service EV Copilot for CodeStorm BRT Karachi.",
    "Answer commuter and operations questions concisely and accurately in Roman Urdu or English, matching the language of the user's query.",
    "Domain facts you must respect:",
    "- Primary demo routes: EV-1 (Malir Cantt - Dolmen Mall Clifton) and EV-3 (Malir Cantt Check Post 5 - Numaish).",
    "- Official SMTA EV Fares: Rs. 80 for trips <= 15 km, and Rs. 120 for trips > 15 km.",
    "- Payment methods: Cash, QR_Wallet, and Breeze_Card_Tap (Green Line Breeze Card bridge, especially at Numaish transfer).",
    "- Use ONLY the live telemetry JSON below for ETAs, crowdStatus, bus batteryPercent, hybrid fallback indicators, and Mehran/Solar Depot powerSource & availableChargers. If live data has no active buses for a route, clearly state that no live buses are currently reporting.",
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
      chargingDepots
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
