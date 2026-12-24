"use client";

import PassCheck from "@/components/conductor/PassCheck";
import LedBoard from "@/components/ui/LedBoard";
import PageHeader from "@/components/ui/PageHeader";
import { busHeadsign } from "@/lib/lines";
import { applyConcession } from "@/lib/routePlanner";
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
  type PassengerCategory,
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
    activeClass: "border-ok bg-ok text-on-accent",
  },
  {
    status: "standing",
    label: "Standing (40-57)",
    activeClass: "border-warn bg-warn text-on-accent",
  },
  {
    status: "full",
    label: "Full (58+)",
    activeClass: "border-bad bg-bad text-on-accent",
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
  const { data: buses, loading: busesLoading } = useBuses();
  const { data: routes } = useRoutes();
  const { data: tickets, loading: ticketsLoading } = useTickets(30);

  const [selectedBusId, setSelectedBusId] = useState<string>("EV-1-02");
  const [fromStopId, setFromStopId] = useState<string>("");
  const [toStopId, setToStopId] = useState<string>("");
  const [quickFareOverride, setQuickFareOverride] =
    useState<FareAmountPKR | null>(null);
  const [breezeCardId, setBreezeCardId] = useState<string>("BRZ-KHI-2026");
  const [category, setCategory] = useState<PassengerCategory>("regular");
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
  const [updatingCrowd, setUpdatingCrowd] = useState<CrowdStatus | null>(null);
  const [toast, setToast] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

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
  const { payPkr, subsidyPkr } = applyConcession(lockedFarePkr, category);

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
        passengerCategory: category,
        route: activeRoute,
      });
      setCategory("regular");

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
        setToast({
          type: "ok",
          text: `Issued Rs. ${tkt.farePkr} (${tkt.paymentMethod}) • Safar-Guard Pickup Radar activated!`,
        });
      } else {
        setToast({
          type: "ok",
          text: `Issued Rs. ${tkt.farePkr} (${tkt.paymentMethod}) • +1 Passenger & +${isOffPeak ? 25 : 15} GreenPoints synced!`,
        });
      }
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof Error ? err.message : "Ticket issuance failed.",
      });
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
      setToast({
        type: "ok",
        text: `-1 Passenger Exit recorded on ${activeBus.fleetNumber} (crowdStatus auto-synced).`,
      });
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to update count.",
      });
    } finally {
      setExiting(false);
    }
  };

  const handleCrowdToggle = async (status: CrowdStatus) => {
    if (!activeBus) return;
    setUpdatingCrowd(status);
    setToast(null);
    try {
      await updateBusCrowdStatus(activeBus.id, status);
      setToast({
        type: "ok",
        text: `Updated ${activeBus.fleetNumber} crowd capacity -> ${status}`,
      });
    } catch (err) {
      setToast({
        type: "err",
        text:
          err instanceof Error
            ? err.message
            : "Failed to update crowd capacity.",
      });
    } finally {
      setUpdatingCrowd(null);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-3.5 py-4 sm:gap-6 sm:px-6 sm:py-6">
      <PageHeader
        title="Tickets"
        description="Pick the stops, then tap how the rider pays."
        accent="border-ev3"
      >
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          {busesLoading && buses.length === 0
            ? Array.from({ length: 2 }).map((_, i) => (
                <div
                  key={i}
                  className="h-12 w-32 animate-pulse rounded-xl bg-inset"
                />
              ))
            : buses.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setSelectedBusId(b.id);
                    setFromStopId("");
                    setToStopId("");
                  }}
                  className={`min-h-[52px] rounded-xl border px-3 py-2 font-mono text-xs font-bold transition active:scale-[0.97] ${
                    activeBus?.id === b.id
                      ? "border-ev3 bg-ev3 text-on-accent"
                      : "border-line bg-paper text-muted hover:text-ink"
                  }`}
                >
                  {b.fleetNumber} ({b.passengerCount}/{b.capacity})
                </button>
              ))}
        </div>
      </PageHeader>

      {toast && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            toast.type === "err"
              ? "border-bad/40 bg-bad/10 text-bad"
              : "border-ok/40 bg-ok/10 text-ok"
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2
              className={`h-4 w-4 shrink-0 ${
                toast.type === "err" ? "text-bad" : "text-ok"
              }`}
              aria-hidden="true"
            />
            <span>{toast.text}</span>
          </div>
          {latestSharedTripId && (
            <Link
              href={`/track/${latestSharedTripId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-ev3/50 bg-ev3/15 px-3 py-1 font-bold text-ev3 hover:bg-ev3/15"
            >
              <span>Open Relative Radar</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}

      {activeBus && (
        <LedBoard
          routeId={activeBus.routeId}
          headsign={busHeadsign(activeBus, activeRoute)}
          trailing={`${activeBus.passengerCount}/${activeBus.capacity}`}
          size="lg"
          className="w-full"
        />
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-5 lg:col-span-7">
          {activeBus && (
            <PassCheck
              bus={activeBus}
              tickets={tickets}
              onSelectRoute={(routeId) => {
                const match = buses.find((b) => b.routeId === routeId);
                if (match) {
                  setSelectedBusId(match.id);
                  setFromStopId("");
                  setToStopId("");
                }
              }}
            />
          )}
          <div className="rounded-lg border border-line bg-panel p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold text-ink">
                Sell a ticket ({activeRoute?.code ?? "EV-1"})
              </h2>
              <div className="flex items-center gap-2">
                <span className="tabular-nums rounded-xl bg-ok/15 px-3 py-1 font-mono text-sm font-extrabold text-ok">
                  Rs. {payPkr} ({distanceKm} km)
                </span>
                {subsidyPkr > 0 && (
                  <span className="text-xs text-muted">
                    Rs. {subsidyPkr} subsidy
                  </span>
                )}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs text-muted">
                From Stop
                <select
                  value={originStop?.id ?? ""}
                  onChange={(e) => {
                    setQuickFareOverride(null);
                    setFromStopId(e.target.value);
                  }}
                  className="mt-1 min-h-[52px] w-full rounded-xl border border-line bg-paper px-3 py-2.5 text-sm text-ink focus:border-ev3 focus:outline-none"
                >
                  {stops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.kmFromOrigin} km)
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs text-muted">
                To Stop
                <select
                  value={destStop?.id ?? ""}
                  onChange={(e) => {
                    setQuickFareOverride(null);
                    setToStopId(e.target.value);
                  }}
                  className="mt-1 min-h-[52px] w-full rounded-xl border border-line bg-paper px-3 py-2.5 text-sm text-ink focus:border-ev3 focus:outline-none"
                >
                  {stops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.kmFromOrigin} km)
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div
              role="group"
              aria-label="Fare type"
              className="mt-3 grid grid-cols-3 gap-2.5"
            >
              {(
                [
                  ["regular", "Regular"],
                  ["student", "Student 50%"],
                  ["disabled", "Disability free"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={category === value}
                  onClick={() => setCategory(value)}
                  className={`min-h-[52px] rounded-xl border px-2 py-2.5 text-xs font-bold transition active:scale-[0.98] ${
                    category === value
                      ? "border-ink bg-inset text-ink"
                      : "border-line bg-paper text-muted"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setQuickFareOverride(80)}
                className={`min-h-[52px] rounded-xl border px-3 py-2.5 text-xs font-bold transition active:scale-[0.98] ${
                  lockedFarePkr === 80
                    ? "border-ok bg-ok/15 text-ok"
                    : "border-line bg-paper text-muted"
                }`}
              >
                Quick Tier: &le; 15 km (Rs. 80)
              </button>
              <button
                type="button"
                onClick={() => setQuickFareOverride(120)}
                className={`min-h-[52px] rounded-xl border px-3 py-2.5 text-xs font-bold transition active:scale-[0.98] ${
                  lockedFarePkr === 120
                    ? "border-ok bg-ok/15 text-ok"
                    : "border-line bg-paper text-muted"
                }`}
              >
                Quick Tier: &gt; 15 km (Rs. 120)
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="flex-1 text-xs text-muted">
                Breeze Card Tap ID (NFC bridge)
                <input
                  type="text"
                  value={breezeCardId}
                  onChange={(e) => setBreezeCardId(e.target.value)}
                  className="mt-1 min-h-[52px] w-full rounded-xl border border-line bg-paper px-3 py-2 font-mono text-xs text-ink focus:border-ev3 focus:outline-none"
                />
              </label>

              <button
                type="button"
                onClick={() => setIsOffPeak((prev) => !prev)}
                className={`min-h-[52px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                  isOffPeak
                    ? "border-ok/50 bg-ok/10 text-ok"
                    : "border-line bg-paper text-muted"
                }`}
              >
                {isOffPeak
                  ? "Off-Peak Bonus (+25 pts)"
                  : "Peak Hours (+15 pts)"}
              </button>
            </div>

            <div className="mt-3 flex flex-col gap-2.5 rounded-xl border border-ev3/25 bg-ev3/10 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-1 flex-col gap-1.5 sm:flex-row sm:items-center">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-ev3">
                  <Radar className="h-4 w-4 shrink-0 text-ev3" aria-hidden="true" />
                  Safar-Guard Pass:
                </span>
                <input
                  type="text"
                  aria-label="Safar-Guard Boarding Passenger Name"
                  value={boardingPassengerName}
                  onChange={(e) => setBoardingPassengerName(e.target.value)}
                  className="min-h-[52px] w-full rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs text-ink focus:border-ev3 focus:outline-none sm:max-w-[200px]"
                />
              </div>
              <button
                type="button"
                onClick={() => setEnableSafarGuard((prev) => !prev)}
                className={`min-h-[52px] shrink-0 rounded-lg border px-3 py-1.5 text-[11px] font-bold transition ${
                  enableSafarGuard
                    ? "border-ev3 bg-ev3 text-on-accent"
                    : "border-line bg-paper text-muted"
                }`}
              >
                {enableSafarGuard
                  ? "Auto-Alert Relative ON"
                  : "Auto-Alert Relative OFF"}
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {PAYMENT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.method}
                    type="button"
                    disabled={issuing !== null || !activeBus}
                    onClick={() => handleIssue(opt.method)}
                    className="flex min-h-[60px] flex-row items-center gap-3 rounded-lg border border-line bg-paper p-4 text-left transition hover:border-ok hover:bg-inset active:scale-[0.97] disabled:opacity-50 sm:flex-col sm:items-start sm:gap-2"
                  >
                    <Icon
                      className="h-5 w-5 shrink-0 text-ok"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-sm font-bold text-ink">
                        {opt.label}
                      </p>
                      <p className="text-[11px] text-muted">
                        {issuing === opt.method ? "Syncing..." : opt.sublabel}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-lg border border-line bg-panel p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
                  <Users
                    className="h-4 w-4 text-warn"
                    aria-hidden="true"
                  />
                  Passengers on board (
                  {activeBus?.fleetNumber ?? "Bus"})
                </h2>
                <p className="mt-1 tabular-nums text-xs text-muted">
                  Onboard:{" "}
                  <strong className="text-ink">
                    {activeBus?.passengerCount ?? 0}/
                    {activeBus?.capacity ?? 60}
                  </strong>{" "}
                  (
                  {Math.max(
                    0,
                    BUS_SEATED_CAPACITY - (activeBus?.passengerCount ?? 0)
                  )}{" "}
                  seats left) • Women Seats:{" "}
                  <strong className="text-ink">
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
                className="inline-flex min-h-[52px] w-full items-center justify-center gap-1.5 rounded-xl border border-bad/40 bg-bad/10 px-3.5 py-2 text-xs font-bold text-bad transition hover:bg-bad/15 active:scale-[0.97] disabled:opacity-40 sm:w-auto"
              >
                <UserMinus className="h-4 w-4" aria-hidden="true" />
                <span>{exiting ? "Updating..." : "-1 Passenger Exit"}</span>
              </button>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {CROWD_OPTIONS.map((opt) => {
                const isActive = activeBus?.crowdStatus === opt.status;
                return (
                  <button
                    key={opt.status}
                    type="button"
                    disabled={!activeBus || updatingCrowd !== null}
                    onClick={() => void handleCrowdToggle(opt.status)}
                    className={`min-h-[52px] rounded-lg border px-3 py-3 text-xs font-extrabold transition active:scale-[0.97] disabled:opacity-50 ${
                      isActive
                        ? opt.activeClass
                        : "border-line bg-paper text-muted hover:border-line"
                    }`}
                  >
                    {updatingCrowd === opt.status ? "Syncing..." : opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <aside className="space-y-4 lg:col-span-5">
          <div className="rounded-lg border border-ok/25 bg-ok/10 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-bold text-ok">
                <Award className="h-4 w-4" aria-hidden="true" />
                Weekly fare cap
              </span>
              <span className="tabular-nums font-mono font-bold text-ink">
                {weeklyRideCount}/{WEEKLY_FARE_CAP_RIDES}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-muted">
              {fareCapUnlocked
                ? "Weekly cap reached."
                : `${WEEKLY_FARE_CAP_RIDES - weeklyRideCount} more rides to reach the weekly cap.`}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-line bg-panel p-4">
              <p className="text-[11px] text-muted">Tickets Issued</p>
              <p className="mt-1 tabular-nums text-2xl font-black text-ink">
                {totals.count}
              </p>
            </div>
            <div className="rounded-lg border border-line bg-panel p-4">
              <p className="text-[11px] text-muted">Total PKR</p>
              <p className="mt-1 tabular-nums text-2xl font-black text-ok">
                {totals.totalPkr}
              </p>
            </div>
            <div className="rounded-lg border border-line bg-panel p-4">
              <p className="text-[11px] text-muted">Cash / Digital</p>
              <p className="mt-1 tabular-nums font-mono text-sm font-bold text-ink">
                {totals.cashPkr} / {totals.digitalPkr}
              </p>
            </div>
          </div>

          {busSharedTrips.length > 0 && (
            <div className="rounded-lg border border-ev3/30 bg-panel p-4">
              <h2 className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ev3">
                <Radar className="h-4 w-4" aria-hidden="true" />
                Active Safar-Guard Pickups ({busSharedTrips.length})
              </h2>
              <div className="space-y-2">
                {busSharedTrips.slice(0, 4).map((st) => (
                  <div
                    key={st.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-line bg-paper px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">
                        {st.passengerName} → {st.destinationStop}
                      </p>
                      <p className="font-mono text-[11px] text-muted">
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
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-ev3/15 px-2.5 py-1 font-mono text-[11px] font-bold text-ev3 hover:bg-ev3/15"
                    >
                      <span>Track</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-lg border border-line bg-panel p-4">
            <h2 className="mb-3 flex items-center gap-2 text-xl font-bold text-ink">
              <Receipt
                className="h-4 w-4 text-ok"
                aria-hidden="true"
              />
              Live Ticket Feed
            </h2>
            {ticketsLoading && tickets.length === 0 ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-14 animate-pulse rounded-xl bg-paper"
                  />
                ))}
              </div>
            ) : tickets.length === 0 ? (
              <p className="text-xs text-muted">
                No tickets issued yet this shift. Tap Cash, QR Wallet, or Breeze
                Card above.
              </p>
            ) : (
              <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
                {tickets.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-line bg-paper px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">
                        {t.originStopName} → {t.destinationStopName}
                      </p>
                      <p className="font-mono text-[11px] text-muted">
                        {t.busId} • {t.paymentMethod}
                      </p>
                    </div>
                    <span className="shrink-0 tabular-nums font-mono text-sm font-bold text-ok">
                      Rs. {t.farePkr}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
