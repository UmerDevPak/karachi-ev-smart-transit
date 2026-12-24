"use client";

import React from "react";
import { Bus } from "lucide-react";
import LedBoard from "@/components/ui/LedBoard";
import { getLine } from "@/lib/lines";
import type { BusTelemetry, TransitRoute } from "@/types/transit";

/**
 * The line diagram you'd find above a bus door: every stop in order, in English
 * and Urdu, with each live bus sitting at the stop it is heading to.
 */
export default function RouteStrip({
  route,
  buses,
  onSelectBus,
}: {
  route: TransitRoute;
  buses: BusTelemetry[];
  onSelectBus: (bus: BusTelemetry) => void;
}) {
  const line = getLine(route.id);
  const onRoute = buses.filter((b) => b.routeId === route.id);

  return (
    <section aria-label={`${route.code} stops`}>
      <h3 className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <LedBoard routeId={route.id} size="sm" />
        <span className="font-semibold text-ink">
          {route.origin} to {route.destination}
        </span>
        <span className="text-muted">every {route.headwayMinutes} min</span>
        {line.serviceStatus === "trial_corridor" && (
          <span className="font-semibold text-warn">Trial service, still being built</span>
        )}
        <span className="text-muted">{line.fleetTags.join(" and ")} buses</span>
      </h3>

      <div className="no-scrollbar overflow-x-auto">
        <ol className="flex min-w-max pt-10">
          {route.stops.map((stop, index) => {
            const here = onRoute.filter((b) => b.nextStopName === stop.name);
            return (
              <li key={stop.id} className="relative w-28 shrink-0 text-center">
                {index > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-[7px] h-1.5 w-1/2"
                    style={{ backgroundColor: line.lineColor }}
                  />
                )}
                {index < route.stops.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 top-[7px] h-1.5 w-1/2"
                    style={{ backgroundColor: line.lineColor }}
                  />
                )}
                <span
                  aria-hidden="true"
                  className="relative mx-auto block h-5 w-5 rounded-full border-4 bg-panel"
                  style={{ borderColor: line.lineColor }}
                />
                <div className="absolute inset-x-0 -top-9 flex justify-center gap-1">
                  {here.map((bus) => (
                    <button
                      key={bus.id}
                      type="button"
                      onClick={() => onSelectBus(bus)}
                      title={`${bus.fleetNumber}, ${bus.etaMinutes} min away`}
                      className="flex h-8 items-center gap-1 rounded-md border border-line bg-inset px-1.5 font-mono text-xs font-semibold text-ink"
                    >
                      <Bus className="h-3.5 w-3.5" aria-hidden="true" />
                      {bus.etaMinutes}m
                      <span className="sr-only">
                        {bus.fleetNumber} arriving at {stop.name}
                      </span>
                    </button>
                  ))}
                </div>
                <p className="mt-2 px-1 text-xs font-semibold leading-tight text-ink">
                  {stop.name}
                </p>
                {stop.urduName && (
                  <p
                    lang="ur"
                    dir="rtl"
                    className="px-1 font-urdu text-xs leading-[2.4] text-muted"
                  >
                    {stop.urduName}
                  </p>
                )}
                {stop.interchangeWith && stop.interchangeWith.length > 0 && (
                  <p className="mt-1 flex flex-wrap justify-center gap-1">
                    <span className="sr-only">Change here for</span>
                    {stop.interchangeWith.map((id) => (
                      <LedBoard key={id} routeId={id} size="sm" />
                    ))}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
