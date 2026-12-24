"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";

const RADIUS = 84;
const SWEEP = 270;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const TRACK = (CIRCUMFERENCE * SWEEP) / 360;

/** Three-quarter dial like an EV dashboard, with a mark at the 25% limit. */
export default function BatteryGauge({
  percent,
  rangeKm,
}: {
  percent: number;
  rangeKm: number;
}) {
  const reduceMotion = useReducedMotion();
  const low = percent < 25;
  const color = low
    ? "var(--color-bad)"
    : percent < 45
      ? "var(--color-warn)"
      : "var(--color-ok)";

  return (
    <div
      role="img"
      aria-label={`Battery ${percent} percent, about ${rangeKm} kilometres left`}
      className="relative mx-auto aspect-square w-full max-w-[260px]"
    >
      <svg viewBox="0 0 200 200" className="h-full w-full">
        <g transform="rotate(135 100 100)" fill="none" strokeLinecap="round">
          <circle
            cx="100"
            cy="100"
            r={RADIUS}
            stroke="var(--color-inset)"
            strokeWidth="14"
            strokeDasharray={`${TRACK} ${CIRCUMFERENCE}`}
          />
          <motion.circle
            cx="100"
            cy="100"
            r={RADIUS}
            stroke={color}
            strokeWidth="14"
            initial={false}
            animate={{
              strokeDasharray: `${(TRACK * percent) / 100} ${CIRCUMFERENCE}`,
            }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 90, damping: 20 }
            }
          />
          <line
            x1={100 + RADIUS - 12}
            y1="100"
            x2={100 + RADIUS + 12}
            y2="100"
            stroke="var(--color-ink)"
            strokeWidth="2"
            transform={`rotate(${SWEEP * 0.25} 100 100)`}
          />
        </g>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center font-mono tabular-nums">
        <span className="text-5xl font-bold leading-none" style={{ color }}>
          {percent}%
        </span>
        <span className="mt-2 text-lg font-bold text-ink">{rangeKm} km</span>
        <span className="font-sans text-xs text-muted">range left</span>
      </div>
    </div>
  );
}
