import type { BrtCorridorMilestone } from "@/types/transit";

/**
 * Verified Dec 2026 Karachi BRT Construction Milestones.
 * Shared by `BrtConstructionTracker` UI and `app/api/chat/route.ts` AI Copilot.
 */
export const KARACHI_BRT_CORRIDORS: readonly BrtCorridorMilestone[] = [
  {
    id: "green-line-phase-2",
    name: "Green Line Phase 2",
    corridor: "Numaish → Municipal Park",
    lengthKm: 1.8,
    completionPct: 75,
    targetCompletion: "Feb–Mar 2027",
    accentColor: "emerald",
    subMilestones: [
      { label: "Extension Length", detail: "1.8 km elevated & at-grade link" },
      { label: "Target Handover", detail: "Feb–Mar 2027" },
    ],
    trafficAlert:
      "3 of 5 MA Jinnah Rd intersections closing; expect Saddar/Garden diversions.",
  },
  {
    id: "red-line-brt",
    name: "Red Line BRT",
    corridor: "Malir Halt → University Rd → Numaish",
    lengthKm: 26.6,
    completionPct: 49,
    targetCompletion: "June 2028",
    accentColor: "rose",
    subMilestones: [
      { label: "Malir Halt Depot", detail: "Target Apr 2027" },
      {
        label: "KGA Ground Underground Depot",
        detail: "Approved Dec 2026",
      },
    ],
    trafficAlert:
      "Heavy construction bottlenecks along University Rd / Hasan Square.",
  },
  {
    id: "yellow-line-brt",
    name: "Yellow Line BRT",
    corridor: "Dawood Chowrangi → Jam Sadiq Bridge → Numaish",
    lengthKm: 21.0,
    completionPct: 60.3,
    targetCompletion: "Dec 2028",
    accentColor: "amber",
    subMilestones: [
      { label: "Jam Sadiq Bridge", detail: "73.9% complete (due Mar 29, 2027)" },
      { label: "Depot 2", detail: "46.7% complete • 24/7 work active" },
    ],
    trafficAlert:
      "24/7 construction active on Jam Sadiq Bridge & Korangi corridor; full corridor due Dec 2028.",
  },
];
