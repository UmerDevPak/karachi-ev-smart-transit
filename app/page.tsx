"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BatteryCharging,
  Bus,
  CreditCard,
  Loader2,
  MapPin,
  ShieldCheck,
  Sparkles,
  Ticket,
  UserCheck,
  Zap,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import type { UserRole } from "@/types/transit";

const ROLE_CARDS: readonly {
  role: UserRole;
  href: string;
  title: string;
  subtitle: string;
  highlights: string[];
  accent: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    role: "commuter",
    href: "/app",
    title: "Commuter Portal",
    subtitle: "Live EV-1 & EV-3 Map + AI Copilot",
    highlights: [
      "Real-time crowd capacity & EV battery health",
      "SMTA Rs. 80 / Rs. 120 fare calculator + Breeze Pass",
      "Roman Urdu & English Gemini Vertex AI Copilot",
    ],
    accent: "border-emerald-500/30 hover:border-emerald-400/70",
    icon: UserCheck,
  },
  {
    role: "driver",
    href: "/driver",
    title: "Driver Cockpit",
    subtitle: "<25% Low-Battery & Haversine Routing",
    highlights: [
      "High-contrast speed, range & next-stop HUD",
      "Auto-ranks active chargers via Haversine distance",
      "Highlights Solar_Backup hubs during KE Grid outages",
    ],
    accent: "border-amber-500/30 hover:border-amber-400/70",
    icon: Bus,
  },
  {
    role: "conductor",
    href: "/conductor",
    title: "Conductor POS",
    subtitle: "Cash, QR Wallet & Breeze Card Bridge",
    highlights: [
      "Thumb-first stop-to-stop Rs. 80 / Rs. 120 fare lock",
      "1-tap Breeze_Card_Tap NFC & digital ledger sync",
      "Giant 3-state Crowd Capacity Toggle for Commuters",
    ],
    accent: "border-sky-500/30 hover:border-sky-400/70",
    icon: Ticket,
  },
  {
    role: "depot_admin",
    href: "/depot",
    title: "Depot Admin & Simulator",
    subtitle: "Mehran Grid Outage & 1500ms GPS Loop",
    highlights: [
      "Toggle KE_Grid / Solar_Backup / Offline live",
      "Play/Pause 1500ms fleet GPS route movement",
      "Battery drain slider, Hybrid Fallback & 1-click Reset",
    ],
    accent: "border-rose-500/30 hover:border-rose-400/70",
    icon: Zap,
  },
];

export default function HomePage() {
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();
  const { signInAsGuestJudge, syncUserRole, firebaseUser } = useAuth();
  const [launching, setLaunching] = useState(false);

  const handleLaunchJudgeDemo = async () => {
    setLaunching(true);
    try {
      await signInAsGuestJudge("commuter");
      router.push("/app");
    } finally {
      setLaunching(false);
    }
  };

  return (
    <main className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-40 h-[420px] bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.18),transparent_68%)]"
      />

      <div className="relative mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:gap-10 sm:px-6 sm:py-12">
        <motion.header
          initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
          className="flex flex-col gap-5 rounded-3xl border border-white/10 bg-slate-900/70 p-5 shadow-2xl backdrop-blur-xl sm:gap-6 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              CodeStorm Hack Day Karachi • EV Transit OS
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/70 px-3 py-1 font-mono text-xs text-slate-300">
              <span
                className={`h-2 w-2 rounded-full ${
                  firebaseUser ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              {firebaseUser ? "Firestore Blaze Sync Ready" : "Connecting Guest Auth"}
            </span>
          </div>

          <div className="max-w-3xl space-y-3">
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl">
              Karachi Peoples Bus EV &amp; BRT Green Line{" "}
              <span className="text-emerald-400">Unified Transit OS</span>
            </h1>
            <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
              Real-time synchronization (&lt;1.5s) across{" "}
              <strong className="text-white">Depot Admin</strong>,{" "}
              <strong className="text-white">Driver</strong>,{" "}
              <strong className="text-white">Conductor</strong>, and{" "}
              <strong className="text-white">Commuters</strong>—solving Mehran
              Depot K-Electric outages, Breeze Card vs. cash ticketing, and live
              Roman Urdu transit guidance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={handleLaunchJudgeDemo}
              disabled={launching}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-2xl bg-emerald-400 px-6 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-300 active:scale-[0.98] disabled:opacity-60 sm:w-auto"
            >
              {launching ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Launch Live Judge Demo</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2">
                <MapPin className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                EV-1 &amp; EV-3 Live OSM
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2">
                <BatteryCharging className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                Mehran KE Grid vs Solar
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2">
                <CreditCard className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                Rs. 80 / 120 Breeze Bridge
              </span>
            </div>
          </div>
        </motion.header>

        <section
          aria-label="4 Connected Role Consoles"
          className="grid gap-4 sm:grid-cols-2"
        >
          {ROLE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href}
                href={card.href}
                onClick={() => void syncUserRole(card.role)}
                className={`group flex flex-col justify-between rounded-2xl border bg-slate-900/65 p-6 transition hover:bg-slate-900 ${card.accent}`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 text-emerald-300">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="text-lg font-semibold text-white">
                          {card.title}
                        </h2>
                        <p className="text-xs text-slate-400">{card.subtitle}</p>
                      </div>
                    </div>
                    <span className="rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1 font-mono text-xs text-slate-300">
                      {card.href}
                    </span>
                  </div>

                  <ul className="mt-4 space-y-1.5 text-xs text-slate-300">
                    {card.highlights.map((h) => (
                      <li key={h} className="flex items-center gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-5 flex items-center gap-1.5 text-xs font-semibold text-emerald-400 group-hover:translate-x-0.5 transition-transform">
                  <span>Open Console</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </Link>
            );
          })}
        </section>
      </div>
    </main>
  );
}
