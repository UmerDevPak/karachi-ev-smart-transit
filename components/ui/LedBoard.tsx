import React from "react";
import { getLine } from "@/lib/lines";
import type { RouteId } from "@/types/transit";

const SIZES = {
  sm: "min-h-[26px] gap-1.5 px-2 text-xs",
  md: "min-h-[36px] gap-2.5 px-2.5 text-sm",
  lg: "min-h-[60px] gap-4 px-4 text-xl sm:text-3xl",
} as const;

/** The lit destination board on the front of a bus, in its line's colour. */
export default function LedBoard({
  routeId,
  headsign,
  trailing,
  size = "md",
  className = "",
}: {
  routeId: RouteId;
  headsign?: string;
  /** Short reading shown at the right end, such as "74%". */
  trailing?: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const line = getLine(routeId);
  return (
    <span
      className={`led-board inline-flex max-w-full items-center rounded-md border font-mono font-bold tabular-nums ${SIZES[size]} ${className}`}
      style={{
        color: line.lineColor,
        backgroundColor: line.badgeBg,
        borderColor: `${line.lineColor}66`,
      }}
    >
      <span className="shrink-0">{routeId}</span>
      {headsign && (
        <span className="min-w-0 flex-1 truncate text-ink">{headsign}</span>
      )}
      {trailing && <span className="shrink-0">{trailing}</span>}
    </span>
  );
}
