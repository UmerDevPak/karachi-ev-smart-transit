"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { Bus, LogIn, Radio, Ticket, UserCheck, Zap } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import type { UserRole } from "@/types/transit";

interface RoleSurfaceItem {
  role: UserRole;
  label: string;
  mobileLabel: string;
  shortLabel: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ROLE_SURFACES: readonly RoleSurfaceItem[] = [
  {
    role: "commuter",
    label: "Commuter",
    mobileLabel: "Commuter",
    shortLabel: "/app",
    href: "/app",
    icon: UserCheck,
  },
  {
    role: "driver",
    label: "Driver",
    mobileLabel: "Driver",
    shortLabel: "/driver",
    href: "/driver",
    icon: Bus,
  },
  {
    role: "conductor",
    label: "Conductor",
    mobileLabel: "POS",
    shortLabel: "/conductor",
    href: "/conductor",
    icon: Ticket,
  },
  {
    role: "depot_admin",
    label: "Depot Simulator",
    mobileLabel: "Depot",
    shortLabel: "/depot",
    href: "/depot",
    icon: Zap,
  },
];

export default function JudgeRoleSwitcher() {
  const pathname = usePathname();
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();
  const {
    firebaseUser,
    effectiveRole,
    loading,
    signInAsGuestJudge,
    syncUserRole,
  } = useAuth();

  const handleSelectSurface = async (item: RoleSurfaceItem) => {
    void syncUserRole(item.role);
    if (pathname !== item.href) {
      router.push(item.href);
    }
  };

  return (
    <motion.aside
      aria-label="Judge Role Switcher"
      initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
      className="fixed bottom-2.5 inset-x-2.5 z-[1100] flex items-center gap-1.5 rounded-2xl border border-white/15 bg-slate-900/95 p-1.5 text-xs text-slate-100 shadow-[0_20px_50px_rgba(0,0,0,0.8)] backdrop-blur-xl sm:inset-x-auto sm:bottom-4 sm:left-1/2 sm:max-w-[96vw] sm:-translate-x-1/2 sm:px-2.5 sm:py-2"
    >
      <Link
        href="/"
        className="hidden items-center gap-2 rounded-xl border border-white/10 bg-slate-950/70 px-2.5 py-2 font-semibold text-slate-200 transition-colors hover:border-emerald-500/40 hover:text-emerald-300 md:flex"
        title="CodeStorm BRT Karachi Home"
      >
        <span className="relative flex h-2 w-2">
          <span
            className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
              firebaseUser ? "animate-ping bg-emerald-400" : "bg-amber-400"
            }`}
          />
          <span
            className={`relative inline-flex h-2 w-2 rounded-full ${
              firebaseUser ? "bg-emerald-400" : "bg-amber-400"
            }`}
          />
        </span>
        <Radio className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
        <span className="tracking-tight">
          {firebaseUser ? "LIVE SYNC" : "OFFLINE"}
        </span>
      </Link>

      <nav
        aria-label="Switch active role surface"
        className="no-scrollbar grid w-full grid-cols-4 gap-1 sm:flex sm:w-auto sm:items-center sm:overflow-x-auto"
      >
        {ROLE_SURFACES.map((item) => {
          const Icon = item.icon;
          const isRouteMatch = pathname === item.href;
          const isActive =
            isRouteMatch || (pathname === "/" && effectiveRole === item.role);

          return (
            <button
              key={item.role}
              type="button"
              onClick={() => handleSelectSurface(item)}
              aria-pressed={isActive}
              className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 font-semibold transition-transform active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 sm:min-h-[40px] sm:shrink-0 sm:flex-row sm:gap-1.5 sm:px-3 ${
                isActive
                  ? "text-slate-950"
                  : "text-slate-300 hover:bg-white/5 hover:text-white"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId={shouldReduceMotion ? undefined : "judge-role-pill"}
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-xl bg-emerald-400 shadow-sm shadow-emerald-500/30"
                />
              )}
              <Icon
                className="relative z-10 h-4 w-4 sm:h-3.5 sm:w-3.5"
                aria-hidden="true"
              />
              <span className="relative z-10 text-[10px] leading-none sm:hidden">
                {item.mobileLabel}
              </span>
              <span className="relative z-10 hidden sm:inline">
                {item.label}
              </span>
              <span className="relative z-10 hidden font-mono text-[10px] opacity-70 lg:inline">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {!firebaseUser && (
        <button
          type="button"
          onClick={() => signInAsGuestJudge(effectiveRole)}
          disabled={loading}
          className="hidden min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-amber-400 px-2.5 py-1.5 font-semibold text-slate-950 transition-transform hover:bg-amber-300 active:scale-[0.97] disabled:opacity-50 sm:flex"
        >
          <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Guest</span>
        </button>
      )}
    </motion.aside>
  );
}
