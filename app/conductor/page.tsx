"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  Banknote,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  QrCode,
  Radar,
  Receipt,
  UserMinus,
  Users,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  useBuses,
  useBusSharedTrips,
  useRoutes,
  useTickets,
} from "@/hooks/useTransitData";
import { calculateSmtaFarePkr } from "@/lib/haversine";
import {
  decrementBusPassenger,
  issueTicket,
  startSharedTrip,
  updateBusCrowdStatus,
} from "@/lib/transitActions";
import {
  BUS_SEATED_CAPACITY,
  BUS_WOMEN_SEATS_MAX,
  WEEKLY_FARE_CAP_RIDES,
  type CrowdStatus,
  type FareAmountPKR,
  type PaymentMethod,
} from "@/types/transit";

const CROWD_OPTIONS: readonly {
  status: CrowdStatus;
  label: string;
  activeClass: string;
}[] = [
  {
    status: "seats_available",
    label: "Seats (<40)",
    activeClass: "border-emerald-400 bg-emerald-400 text-slate-950",
  },
  {
    status: "standing",
    label: "Standing (40-57)",
    activeClass: "border-amber-400 bg-amber-400 text-slate-950",
  },
  {
    status: "full",
    label: "Full (58+)",
    activeClass: "border-rose-500 bg-rose-500 text-white",
  },
];

const PAYMENT_OPTIONS: readonly {
  method: PaymentMethod;
  label: string;
  sublabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    method: "Cash",
    label: "Cash",
    sublabel: "+1 Passenger & Log",
    icon: Banknote,
  },
  {
    method: "QR_Wallet",
    label: "QR_Wallet",
    sublabel: "+1 Passenger & Points",
    icon: QrCode,
  },
  {
    method: "Breeze_Card_Tap",
    label: "Breeze_Card_Tap",
    sublabel: "NFC + Fare Cap Credit",
    icon: CreditCard,
  },
];

export default function ConductorPosPage() {
  const { profile } = useAuth();
  const { data: buses } = useBuses();
  const { data: routes } = useRoutes();
  const { data: tickets } = useTickets(30);

  const [selectedBusId, setSelectedBusId] = useState<string>("EV-1-02");
  const [fromStopId, setFromStopId] = useState<string>("");
  const [toStopId, setToStopId] = useState<string>("");
  const [quickFareOverride, setQuickFareOverride] =
    useState<FareAmountPKR | null>(null);
  const [breezeCardId, setBreezeCardId] = useState<string>("BRZ-KHI-2026");
  const [isOffPeak, setIsOffPeak] = useState<boolean>(true);
  const [enableSafarGuard, setEnableSafarGuard] = useState<boolean>(true);
  const [boardingPassengerName, setBoardingPassengerName] = useState<string>(
    "Ayesha / Student Pass"
  );
  const [latestSharedTripId, setLatestSharedTripId] = useState<string | null>(
    null
  );
  const [issuing, setIssuing] = useState<PaymentMethod | null>(null);
  const [exiting, setExiting] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  const activeBus = useMemo(
    () => buses.find((b) => b.id === selectedBusId) ?? buses[0],
    [buses, selectedBusId]
  );

  const { data: busSharedTrips } = useBusSharedTrips(activeBus?.id);

  const activeRoute = useMemo(
    () => routes.find((r) => r.id === activeBus?.routeId) ?? routes[0],
    [routes, activeBus]
  );

  const stops = activeRoute?.stops ?? [];
  const originStop = stops.find((s) => s.id === fromStopId) ?? stops[0];
  const destStop =
    stops.find((s) => s.id === toStopId) ?? stops[stops.length - 1];

  const distanceKm =
    quickFareOverride === 80
      ? 10
      : quickFareOverride === 120
        ? 19
        : originStop && destStop
          ? Math.round(
              Math.abs(destStop.kmFromOrigin - originStop.kmFromOrigin) * 10
            ) / 10
          : 10;

  const lockedFarePkr = quickFareOverride ?? calculateSmtaFarePkr(distanceKm);

  const weeklyRideCount = profile?.weeklyRideCount ?? 8;
  const fareCapUnlocked = weeklyRideCount >= WEEKLY_FARE_CAP_RIDES;
  const effectiveFareDisplay = fareCapUnlocked
    ? lockedFarePkr / 2
    : lockedFarePkr;

  const totals = useMemo(() => {
    let totalPkr = 0;
    let cashPkr = 0;
    let digitalPkr = 0;
    for (const t of tickets) {
      totalPkr += t.farePkr;
      if (t.paymentMethod === "Cash") cashPkr += t.farePkr;
      else digitalPkr += t.farePkr;
    }
    return {
      count: tickets.length,
      totalPkr,
      cashPkr,
      digitalPkr,
    };
  }, [tickets]);

  const handleIssue = async (method: PaymentMethod) => {
    if (!activeBus || !activeRoute) return;
    setIssuing(method);
    setToast(null);
    setLatestSharedTripId(null);
    try {
      const tkt = await issueTicket({
        routeId: activeBus.routeId,
        busId: activeBus.id,
        originStopName: originStop?.name ?? activeRoute.origin,
        destinationStopName: destStop?.name ?? activeRoute.destination,
        distanceKm,
        paymentMethod: method,
        breezeCardId: method === "Breeze_Card_Tap" ? breezeCardId : undefined,
        isOffPeak,
        route: activeRoute,
      });

      if (
        enableSafarGuard &&
        (method === "QR_Wallet" || method === "Breeze_Card_Tap")
      ) {
        const destIdx = Math.max(
          0,
          stops.findIndex((s) => s.id === destStop?.id)
        );
        const createdTrip = await startSharedTrip({
          bus: activeBus,
          route: activeRoute,
          passengerName: boardingPassengerName,
          guardianName: "Family Guardian",
          boardingStop: originStop?.name ?? activeRoute.origin,
          destinationStopIndex: destIdx,
        });
        setLatestSharedTripId(createdTrip.id);
        setToast(
          `Issued Rs. ${tkt.farePkr} (${tkt.paymentMethod}) • Safar-Guard Pickup Radar activated!`
        );
      } else {
        setToast(
          `Issued Rs. ${tkt.farePkr} (${tkt.paymentMethod}) • +1 Passenger & +${isOffPeak ? 25 : 15} GreenPoints synced!`
        );
      }
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Ticket issuance failed.");
    } finally {
      setIssuing(null);
    }
  };

  const handlePassengerExit = async () => {
    if (!activeBus) return;
    setExiting(true);
    setToast(null);
    try {
      await decrementBusPassenger(activeBus.id);
      setToast(
        `-1 Passenger Exit recorded on ${activeBus.fleetNumber} (crowdStatus auto-synced).`
      );
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Failed to update count.");
    } finally {
      setExiting(false);
    }
  };

  const handleCrowdToggle = async (status: CrowdStatus) => {
    if (!activeBus) return;
    await updateBusCrowdStatus(activeBus.id, status);
    setToast(`Updated ${activeBus.fleetNumber} crowd capacity -> ${status}`);
  };

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-slate-900/80 p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-400">
            CONDUCTOR RAPID POS &amp; BREEZE CARD BRIDGE
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">
            Thumb-First Ticketing, Exact Load &amp; GreenMiles Perks
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {buses.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => {
                setSelectedBusId(b.id);
                setFromStopId("");
                setToStopId("");
              }}
              className={`rounded-xl border px-3 py-2 font-mono text-xs font-bold transition active:scale-[0.97] ${
                activeBus?.id === b.id
                  ? "border-sky-400 bg-sky-400 text-slate-950"
                  : "border-white/10 bg-slate-950 text-slate-300 hover:text-white"
              }`}
            >
              {b.fleetNumber} ({b.passengerCount}/{b.capacity})
            </button>
          ))}
        </div>
      </header>

      {toast && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs font-medium text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2
              className="h-4 w-4 text-emerald-400"
              aria-hidden="true"
            />
            <span>{toast}</span>
          </div>
          {latestSharedTripId && (
            <Link
              href={`/track/${latestSharedTripId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/50 bg-cyan-500/20 px-2.5 py-1 font-bold text-cyan-200 hover:bg-cyan-500/30"
            >
              <span>Open Relative Radar</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-5 lg:col-span-7">
          <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">
                1. Stop-to-Stop Fare Lock ({activeRoute?.code ?? "EV-1"})
              </h2>
              <div className="flex items-center gap-2">
                <span className="tabular-nums rounded-xl bg-emerald-400/20 px-3 py-1 font-mono text-sm font-extrabold text-emerald-300">
                  Rs. {effectiveFareDisplay} ({distanceKm} km)
                </span>
                {fareCapUnlocked && (
                  <span className="rounded-lg bg-sky-400/20 px-2 py-1 font-mono text-[10px] font-bold text-sky-300">
                    50% LOYALTY
                  </span>
                )}
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs text-slate-400">
                From Stop
                <select
                  value={originStop?.id ?? ""}
                  onChange={(e) => {
                    setQuickFareOverride(null);
                    setFromStopId(e.target.value);
                  }}
                  className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                >
                  {stops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.kmFromOrigin} km)
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs text-slate-400">
                To Stop
                <select
                  value={destStop?.id ?? ""}
                  onChange={(e) => {
                    setQuickFareOverride(null);
                    setToStopId(e.target.value);
                  }}
                  className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                >
                  {stops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.kmFromOrigin} km)
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setQuickFareOverride(80)}
                className={`rounded-xl border py-2.5 text-xs font-bold transition active:scale-[0.98] ${
                  lockedFarePkr === 80
                    ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                    : "border-white/10 bg-slate-950 text-slate-300"
                }`}
              >
                Quick Tier: &le; 15 km (Rs. 80)
              </button>
              <button
                type="button"
                onClick={() => setQuickFareOverride(120)}
                className={`rounded-xl border py-2.5 text-xs font-bold transition active:scale-[0.98] ${
                  lockedFarePkr === 120
                    ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                    : "border-white/10 bg-slate-950 text-slate-300"
                }`}
              >
                Quick Tier: &gt; 15 km (Rs. 120)
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="min-w-[200px] flex-1 text-xs text-slate-400">
                Breeze Card Tap ID (NFC bridge)
                <input
                  type="text"
                  value={breezeCardId}
                  onChange={(e) => setBreezeCardId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                />
              </label>

              <button
                type="button"
                onClick={() => setIsOffPeak((prev) => !prev)}
                className={`mt-4 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  isOffPeak
                    ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-300"
                    : "border-white/10 bg-slate-950 text-slate-400"
                }`}
              >
                {isOffPeak ? "Off-Peak Bonus (+25 pts)" : "Peak Hours (+15 pts)"}
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/25 bg-cyan-950/25 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <Radar className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                <label className="text-[11px] text-cyan-100">
                  Safar-Guard Boarding Pass:
                  <input
                    type="text"
                    value={boardingPassengerName}
                    onChange={(e) => setBoardingPassengerName(e.target.value)}
                    className="ml-2 rounded-lg border border-white/10 bg-slate-950 px-2 py-1 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={() => setEnableSafarGuard((prev) => !prev)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                  enableSafarGuard
                    ? "border-cyan-400 bg-cyan-400 text-slate-950"
                    : "border-white/15 bg-slate-950 text-slate-400"
                }`}
              >
                {enableSafarGuard
                  ? "Auto-Alert Relative ON (QR/Breeze)"
                  : "Auto-Alert Relative OFF"}
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {PAYMENT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.method}
                    type="button"
                    disabled={issuing !== null || !activeBus}
                    onClick={() => handleIssue(opt.method)}
                    className="flex flex-col items-start gap-2 rounded-2xl border border-white/15 bg-slate-950 p-4 text-left transition hover:border-emerald-400 hover:bg-slate-800 active:scale-[0.97] disabled:opacity-50"
                  >
                    <Icon
                      className="h-5 w-5 text-emerald-400"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-sm font-bold text-white">
                        {opt.label}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {issuing === opt.method ? "Syncing..." : opt.sublabel}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                  <Users
                    className="h-4 w-4 text-amber-400"
                    aria-hidden="true"
                  />
                  2. Exact Passenger Count &amp; Crowd Sync (
                  {activeBus?.fleetNumber ?? "Bus"})
                </h2>
                <p className="mt-1 tabular-nums text-xs text-slate-300">
                  Onboard:{" "}
                  <strong className="text-white">
                    {activeBus?.passengerCount ?? 0}/{activeBus?.capacity ?? 60}
                  </strong>{" "}
                  ({Math.max(0, BUS_SEATED_CAPACITY - (activeBus?.passengerCount ?? 0))}{" "}
                  seats left) • Women Seats:{" "}
                  <strong className="text-pink-300">
                    {activeBus?.womenSeatsAvailable ?? 0}/{BUS_WOMEN_SEATS_MAX}
                  </strong>
                </p>
              </div>

              <button
                type="button"
                disabled={
                  exiting || !activeBus || (activeBus.passengerCount ?? 0) <= 0
                }
                onClick={handlePassengerExit}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-200 transition hover:bg-rose-500/25 active:scale-[0.97] disabled:opacity-40"
              >
                <UserMinus className="h-4 w-4" aria-hidden="true" />
                <span>-1 Passenger Exit</span>
              </button>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2.5">
              {CROWD_OPTIONS.map((opt) => {
                const isActive = activeBus?.crowdStatus === opt.status;
                return (
                  <button
                    key={opt.status}
                    type="button"
                    disabled={!activeBus}
                    onClick={() => handleCrowdToggle(opt.status)}
                    className={`rounded-2xl border py-3.5 text-xs font-extrabold transition active:scale-[0.97] ${
                      isActive
                        ? opt.activeClass
                        : "border-white/10 bg-slate-950 text-slate-300 hover:border-white/25"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <aside className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-bold text-emerald-300">
                <Award className="h-4 w-4" aria-hidden="true" />
                OMNY-Style 10-Ride Weekly Fare Cap
              </span>
              <span className="tabular-nums font-mono font-bold text-white">
                {weeklyRideCount}/{WEEKLY_FARE_CAP_RIDES}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-300">
              {fareCapUnlocked
                ? "50% Student/Regular Loyalty Discount active for Ride #11+!"
                : `${WEEKLY_FARE_CAP_RIDES - weeklyRideCount} more rides to unlock 50% Loyalty Discount.`}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-white/10 bg-slate-900 p-4">
              <p className="text-[11px] text-slate-400">Tickets</p>
              <p className="mt-1 tabular-nums text-2xl font-black text-white">
                {totals.count}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-900 p-4">
              <p className="text-[11px] text-slate-400">Total PKR</p>
              <p className="mt-1 tabular-nums text-2xl font-black text-emerald-400">
                {totals.totalPkr}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-900 p-4">
              <p className="text-[11px] text-slate-400">Cash / Digital</p>
              <p className="mt-1 tabular-nums font-mono text-xs font-bold text-slate-200">
                {totals.cashPkr} / {totals.digitalPkr}
              </p>
            </div>
          </div>

          {busSharedTrips.length > 0 && (
            <div className="rounded-2xl border border-cyan-500/30 bg-slate-900/85 p-4">
              <h2 className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
                <Radar className="h-4 w-4" aria-hidden="true" />
                Active Safar-Guard Pickups ({busSharedTrips.length})
              </h2>
              <div className="space-y-2">
                {busSharedTrips.slice(0, 4).map((st) => (
                  <div
                    key={st.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/75 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">
                        {st.passengerName} → {st.destinationStop}
                      </p>
                      <p className="font-mono text-[10px] text-slate-400">
                        {st.status}
                        {st.guardianReply
                          ? ` • Guardian: ${st.guardianReply}`
                          : ""}
                      </p>
                    </div>
                    <Link
                      href={`/track/${st.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/20 px-2 py-1 font-mono text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/30"
                    >
                      <span>Track</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
              <Receipt
                className="h-4 w-4 text-emerald-400"
                aria-hidden="true"
              />
              Live Ticket Feed
            </h2>
            <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
              {tickets.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/75 px-3 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">
                      {t.originStopName} → {t.destinationStopName}
                    </p>
                    <p className="font-mono text-[11px] text-slate-400">
                      {t.busId} • {t.paymentMethod}
                    </p>
                  </div>
                  <span className="tabular-nums font-mono text-sm font-bold text-emerald-300">
                    Rs. {t.farePkr}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
