"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bus, Ticket, UserCheck, Zap } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import type { UserRole } from "@/types/transit";

const ROLE_SURFACES: readonly {
  role: UserRole;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { role: "commuter", label: "Rider", href: "/app", icon: UserCheck },
  { role: "driver", label: "Driver", href: "/driver", icon: Bus },
  { role: "conductor", label: "Conductor", href: "/conductor", icon: Ticket },
  { role: "depot_admin", label: "Depot", href: "/depot", icon: Zap },
];

const subscribeNever = () => () => {};

/** Top bar that doubles as the judge role switcher. */
export default function JudgeRoleSwitcher() {
  const pathname = usePathname();
  const router = useRouter();
  const { firebaseUser, syncUserRole } = useAuth();
  // Auth state only exists in the browser; render the server value until hydrated.
  const hydrated = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false
  );
  const live = hydrated && Boolean(firebaseUser);

  return (
    <header className="sticky top-0 z-[1100] border-b border-line bg-paper text-ink">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-4 px-3 sm:px-6">
        <Link href="/" className="flex min-h-[52px] items-center gap-2.5">
          <span className="font-display text-xl font-bold leading-none">
            Karachi BRT
          </span>
          <span className="flex items-center gap-1.5 text-xs font-medium text-muted">
            <span
              className={`h-2 w-2 rounded-full ${live ? "bg-ok" : "bg-muted"}`}
            />
            {live ? "Live" : "Connecting"}
          </span>
        </Link>

        <nav aria-label="Switch role" className="flex w-full sm:w-auto">
          {ROLE_SURFACES.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <button
                key={item.role}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  void syncUserRole(item.role);
                  if (!active) router.push(item.href);
                }}
                className={`flex min-h-[48px] flex-1 items-center justify-center gap-1 whitespace-nowrap border-b-2 px-1 text-xs font-semibold transition-colors sm:flex-none sm:gap-1.5 sm:px-4 sm:text-sm ${
                  active
                    ? "border-brand text-ink"
                    : "border-transparent text-muted hover:text-ink"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
