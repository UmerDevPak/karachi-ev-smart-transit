"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import RouteStrip from "@/components/commuter/RouteStrip";
import { useAuth } from "@/context/AuthContext";
import { useBuses, useRoutes } from "@/hooks/useTransitData";
import type { UserRole } from "@/types/transit";

const STAFF: readonly {
  role: UserRole;
  href: string;
  title: string;
  text: string;
  accent: string;
}[] = [
  {
    role: "driver",
    href: "/driver",
    title: "Drivers",
    text: "See your battery, report traffic and reserve a working charger.",
    accent: "border-warn",
  },
  {
    role: "conductor",
    href: "/conductor",
    title: "Conductors",
    text: "Sell a ticket by cash, QR or Breeze Card and update how full the bus is.",
    accent: "border-ev3",
  },
  {
    role: "depot_admin",
    href: "/depot",
    title: "Depot staff",
    text: "Switch depot power and send a replacement bus.",
    accent: "border-bad",
  },
];

export default function HomePage() {
  const router = useRouter();
  const { syncUserRole } = useAuth();
  const { data: routes } = useRoutes();
  const { data: buses } = useBuses();

  const openRider = () => {
    void syncUserRole("commuter");
    router.push("/app");
  };

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-3 py-8 sm:px-6 sm:py-12">
      <header>
        <h1 className="max-w-2xl text-5xl font-bold leading-[0.95] text-ink sm:text-7xl">
          Know when your bus is coming
        </h1>
        <p className="mt-4 max-w-xl text-lg text-muted">
          Live Peoples Bus electric routes for Karachi, with seats, fares and
          help in Roman Urdu or English.
        </p>
        <button
          type="button"
          onClick={openRider}
          className="mt-6 min-h-[52px] rounded-md bg-ink px-7 text-base font-semibold text-on-accent hover:bg-ink/90"
        >
          Find my bus
        </button>
      </header>

      {routes.length > 0 && (
        <div className="space-y-6 rounded-lg border border-line bg-panel p-4 sm:p-5">
          {routes.map((route) => (
            <RouteStrip
              key={route.id}
              route={route}
              buses={buses}
              onSelectBus={openRider}
            />
          ))}
        </div>
      )}

      <section aria-labelledby="staff">
        <h2 id="staff" className="text-2xl font-bold">
          For staff
        </h2>
        <ul className="mt-3 grid gap-4 md:grid-cols-3">
          {STAFF.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={() => void syncUserRole(item.role)}
                className={`block h-full border-t-4 ${item.accent} bg-panel p-4 hover:bg-inset`}
              >
                <span className="block font-display text-xl font-bold text-ink">
                  {item.title}
                </span>
                <span className="mt-1 block text-sm text-muted">{item.text}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
