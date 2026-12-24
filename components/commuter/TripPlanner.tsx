"use client";

import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Flag, Footprints, LocateFixed, Repeat } from "lucide-react";
import LedBoard from "@/components/ui/LedBoard";
import {
  applyConcession,
  GPS_PRESETS,
  listStopNames,
  locationOfStop,
  walkMinutes,
  type JourneyResult,
} from "@/lib/routePlanner";
import type {
  JourneyPlan,
  JourneyRideLeg,
  PassengerCategory,
  TransitRoute,
  UserLocation,
} from "@/types/transit";

const FIELD =
  "min-h-[52px] w-full rounded-lg border border-line bg-inset px-3 text-base font-medium text-ink";

const CATEGORIES: readonly { value: PassengerCategory; label: string }[] = [
  { value: "regular", label: "Regular" },
  { value: "student", label: "Student, 50% off" },
  { value: "disabled", label: "Disability, free" },
];

/** Beyond this the rider is not in the city, so a walking route is no help. */
const OUT_OF_CITY_METERS = 40_000;

function LegStep({ leg }: { leg: JourneyRideLeg }) {
  return (
    <li className="relative pl-9">
      <span
        aria-hidden="true"
        className="absolute bottom-0 left-[9px] top-0 w-1.5 rounded-full"
        style={{
          backgroundColor: leg.lineColor,
          boxShadow: `0 0 12px ${leg.lineColor}`,
        }}
      />
      <div className="flex items-start gap-3">
        <LedBoard
          routeId={leg.routeId}
          headsign={leg.headsign}
          className="min-w-0 flex-1"
        />
        <p className="shrink-0 text-right font-mono text-sm font-bold tabular-nums leading-tight">
          {leg.waitMins} min
          <span
            className={`block text-xs font-medium ${leg.etaSource === "live" ? "text-ok" : "text-muted"}`}
          >
            {leg.etaSource === "live" ? "live" : "estimate"}
          </span>
        </p>
      </div>
      <p className="mt-2 text-sm text-ink">
        Ride {leg.stopsToRide} {leg.stopsToRide === 1 ? "stop" : "stops"} to{" "}
        <strong>{leg.dropStop.name}</strong>
      </p>
      <p className="text-sm text-muted">
        {leg.rideMins} min, {leg.distanceKm} km
        {leg.busId &&
          `, bus ${leg.busId} has ${leg.busPassengerCount}/60 on board`}
      </p>
      {leg.isTrialCorridor && (
        <p className="mt-1 text-sm text-warn">
          Red Line is a trial corridor. Check that it is running before you go.
        </p>
      )}
    </li>
  );
}

function Itinerary({ plan }: { plan: JourneyPlan }) {
  const { walkToStop, legs, transfer } = plan;
  return (
    <ol className="space-y-4">
      <li className="relative pl-9">
        <Footprints
          className="absolute left-0.5 top-0.5 h-5 w-5 text-gps"
          aria-hidden="true"
        />
        <p className="text-sm">
          {walkToStop.walkMins === 0 ? (
            <>
              Start at <strong>{walkToStop.boardingStop.name}</strong>
            </>
          ) : (
            <>
              Walk to <strong>{walkToStop.boardingStop.name}</strong>
              <span className="block text-muted">
                {walkToStop.distanceMeters} m, about {walkToStop.walkMins} min
              </span>
            </>
          )}
        </p>
      </li>

      <LegStep leg={legs[0]} />

      {transfer && legs[1] && (
        <>
          <li className="relative rounded-lg border border-warn/50 bg-warn/10 py-3 pl-9 pr-3">
            <Repeat
              className="absolute left-2 top-3.5 h-5 w-5 text-warn"
              aria-hidden="true"
            />
            <p className="font-semibold text-ink">{transfer.instruction}</p>
            {transfer.isLongLink && (
              <p className="mt-1 text-sm text-muted">
                These lines do not meet. It is a {transfer.walkMins} min walk, or
                take a rickshaw.
              </p>
            )}
          </li>
          <LegStep leg={legs[1]} />
        </>
      )}

      <li className="relative pl-9">
        <Flag
          className="absolute left-0.5 top-0.5 h-5 w-5 text-ink"
          aria-hidden="true"
        />
        <p className="text-sm">
          Get off at <strong>{plan.destinationName}</strong>
        </p>
      </li>
    </ol>
  );
}

export default function TripPlanner({
  routes,
  location,
  onLocationChange,
  destination,
  onDestinationChange,
  category,
  onCategoryChange,
  result,
  plan,
  onSelectPlan,
  onGetPass,
}: {
  routes: TransitRoute[];
  location: UserLocation | null;
  onLocationChange: (location: UserLocation) => void;
  destination: string;
  onDestinationChange: (name: string) => void;
  category: PassengerCategory;
  onCategoryChange: (category: PassengerCategory) => void;
  result: JourneyResult | null;
  plan: JourneyPlan | null;
  onSelectPlan: (id: string) => void;
  onGetPass: (plan: JourneyPlan) => Promise<void>;
}) {
  const reduceMotion = useReducedMotion();
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [savingPass, setSavingPass] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);

  const stopNames = listStopNames(routes);
  const nearest = result?.nearest ?? null;
  const outOfCity =
    nearest !== null && nearest.distanceMeters > OUT_OF_CITY_METERS;
  const fare = plan && applyConcession(plan.combinedFarePkr, category);

  const locate = () => {
    setLocationError(null);
    if (!("geolocation" in navigator)) {
      setLocationError(
        "This browser cannot share your location. Choose a starting stop below."
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        onLocationChange({
          lat: coords.latitude,
          lng: coords.longitude,
          label: "Your location",
          source: "gps",
        });
      },
      (err) => {
        setLocating(false);
        setLocationError(
          err.code === err.PERMISSION_DENIED
            ? "Location is blocked for this site. Allow it in your browser, or choose a starting stop below."
            : "Your location could not be found. Try again outdoors, or choose a starting stop below."
        );
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 }
    );
  };

  const getPass = async () => {
    if (!plan) return;
    setSavingPass(true);
    setPassError(null);
    try {
      await onGetPass(plan);
    } catch (err) {
      setPassError(
        `Your pass was not saved. ${err instanceof Error ? err.message : "Try again."}`
      );
    } finally {
      setSavingPass(false);
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold leading-tight">Where are you going?</h1>

      <div className="space-y-3">
        <button
          type="button"
          onClick={locate}
          disabled={locating}
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-lg bg-gps px-4 font-semibold text-on-accent hover:bg-gps/90 disabled:opacity-60"
        >
          <LocateFixed
            className={`h-5 w-5 ${locating ? "animate-pulse" : ""}`}
            aria-hidden="true"
          />
          {locating ? "Finding you…" : "Use my live location"}
        </button>

        <div
          role="group"
          aria-label="Simulated GPS positions"
          className="flex flex-wrap gap-2"
        >
          {GPS_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              aria-pressed={location?.label === preset.label}
              onClick={() => {
                setLocationError(null);
                onLocationChange(preset);
              }}
              className={`min-h-[44px] rounded-lg border px-3 text-sm ${
                location?.label === preset.label
                  ? "border-gps bg-gps/15 text-ink"
                  : "border-line text-muted hover:text-ink"
              }`}
            >
              Simulate GPS: {preset.label}
            </button>
          ))}
        </div>

        {locationError && (
          <p role="alert" className="text-sm text-bad">
            {locationError}
          </p>
        )}

        <label className="block text-sm text-muted">
          Start from
          <select
            value={location?.source === "stop" ? location.label : ""}
            onChange={(e) => {
              const next = locationOfStop(e.target.value, routes);
              if (next) onLocationChange(next);
            }}
            className={`${FIELD} mt-1`}
          >
            <option value="" disabled>
              {location && location.source !== "stop"
                ? location.label
                : "Choose a stop"}
            </option>
            {stopNames.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>

        <label className="block text-sm text-muted">
          Go to
          <select
            value={destination}
            onChange={(e) => onDestinationChange(e.target.value)}
            className={`${FIELD} mt-1`}
          >
            <option value="" disabled>
              Choose a stop
            </option>
            {stopNames.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
      </div>

      {nearest && !outOfCity && location?.source !== "stop" && (
        <p className="text-sm">
          Nearest stop: <strong>{nearest.stop.name}</strong>
          <span className="text-muted">
            , {nearest.distanceMeters} m, about{" "}
            {walkMinutes(nearest.distanceMeters)} min on foot
          </span>
        </p>
      )}
      {outOfCity && (
        <p role="alert" className="text-sm text-warn">
          You appear to be outside Karachi. Choose a starting stop to plan a trip.
        </p>
      )}
      {result?.alreadyThere && (
        <p className="text-sm">You are already at {destination}.</p>
      )}

      <AnimatePresence mode="wait">
        {plan && fare && !outOfCity && (
          <motion.section
            key={plan.id}
            aria-label="Your trip"
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className="space-y-5 border-t border-line pt-5"
          >
            {result && result.plans.length > 1 && (
              <div role="group" aria-label="Trip options" className="flex gap-2">
                {result.plans.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={option.id === plan.id}
                    onClick={() => onSelectPlan(option.id)}
                    className={`min-h-[52px] flex-1 rounded-lg border px-2 text-sm ${
                      option.id === plan.id
                        ? "border-ink bg-inset"
                        : "border-line text-muted hover:text-ink"
                    }`}
                  >
                    <span className="block font-mono font-bold tabular-nums">
                      {option.totalMins} min
                    </span>
                    <span className="block text-xs">
                      {option.legs.map((l) => l.routeId).join(" + ")}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <p className="flex items-baseline justify-between gap-3">
              <span className="font-mono text-4xl font-bold tabular-nums">
                {plan.totalMins} min
              </span>
              <span className="text-sm text-muted">
                {plan.kind === "direct" ? "One bus" : "Two buses, one change"}
              </span>
            </p>

            <Itinerary plan={plan} />

            <fieldset>
              <legend className="text-sm text-muted">Who is travelling?</legend>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    aria-pressed={category === c.value}
                    onClick={() => onCategoryChange(c.value)}
                    className={`min-h-[44px] flex-1 whitespace-nowrap rounded-lg border px-3 text-sm ${
                      category === c.value
                        ? "border-ink bg-inset font-semibold"
                        : "border-line text-muted hover:text-ink"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="font-mono text-4xl font-bold tabular-nums">
                  Rs. {fare.payPkr}
                </p>
                {plan.transferSavingsPkr > 0 && (
                  <p className="text-sm text-ok">
                    One fare for both buses. Two tickets would cost Rs.{" "}
                    {plan.separateFarePkr} at full price.
                  </p>
                )}
                {category !== "regular" && (
                  <p className="text-sm text-muted">
                    Carry your card. The conductor will check it.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => void getPass()}
                disabled={savingPass}
                className="min-h-[52px] w-full rounded-lg bg-ink px-6 font-semibold text-on-accent hover:bg-ink/90 disabled:opacity-60 sm:w-auto"
              >
                {savingPass ? "Saving pass…" : "Get QR pass"}
              </button>
            </div>
            {passError && (
              <p role="alert" className="text-sm text-bad">
                {passError}
              </p>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
