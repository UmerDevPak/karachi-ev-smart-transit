"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Bot, Loader2, MessageSquare, Send, Sparkles, X } from "lucide-react";
import LedBoard from "@/components/ui/LedBoard";
import {
  locationOfStop,
  planSmartJourney,
  readTripFromText,
} from "@/lib/routePlanner";
import type {
  BusTelemetry,
  ChargingDepot,
  CommuterPerksContext,
  CopilotChatResponse,
  JourneyPlan,
  TransitRoute,
  UserLocation,
} from "@/types/transit";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  provider?: string;
  journey?: JourneyPlan;
}

const QUICK_PROMPTS = [
  "Nazimabad se Clifton kaise jaun?",
  "KU se Nazimabad jana hai, kaunsi bus pakrun?",
  "Karsaz se Clifton EV-1 mein women seats khali hain?",
  "Red Line kab complete hogi?",
] as const;

interface CopilotDrawerProps {
  buses: BusTelemetry[];
  routes: TransitRoute[];
  chargingDepots: ChargingDepot[];
  commuterPerks?: CommuterPerksContext;
  userLocation?: UserLocation | null;
  /** The trip on screen, used when the message names no other one. */
  journey?: JourneyPlan | null;
  externalOpen?: boolean;
  onExternalOpenChange?: (open: boolean) => void;
  hideTriggerButton?: boolean;
}

const subscribeNever = () => () => {};

export default function CopilotDrawer({
  buses,
  routes,
  chargingDepots,
  commuterPerks,
  userLocation = null,
  journey = null,
  externalOpen,
  onExternalOpenChange,
  hideTriggerButton = false,
}: CopilotDrawerProps) {
  const shouldReduceMotion = useReducedMotion();
  const mounted = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false
  );
  const [internalOpen, setInternalOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Assalam-o-Alaikum! Batayein kahan jana hai, main bus aur transfer bata doonga. Seats, kiraya ya traffic ke baare mein bhi pooch sakte hain.",
    },
  ]);

  const isControlled = typeof externalOpen === "boolean";
  const open = isControlled ? externalOpen : internalOpen;
  const setOpen = (next: boolean) => {
    if (isControlled) {
      onExternalOpenChange?.(next);
    } else {
      setInternalOpen(next);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isControlled) onExternalOpenChange?.(false);
        else setInternalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isControlled, onExternalOpenChange]);

  const sendQuery = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed || sending) return;

    const trip = readTripFromText(trimmed, routes);
    const start = trip.originName
      ? locationOfStop(trip.originName, routes)
      : userLocation;
    const askedPlan =
      trip.destinationName && start
        ? (planSmartJourney({
            origin: start,
            destinationName: trip.destinationName,
            routes,
            buses,
          }).plans[0] ?? null)
        : null;
    // A named destination with no known start must not fall back to another trip.
    const activePlan = trip.destinationName ? askedPlan : journey;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userQuery: trimmed,
          buses,
          routes,
          chargingDepots,
          commuterPerks,
          userLocation: start,
          journey: activePlan,
        }),
      });

      const data = (await res.json()) as Partial<CopilotChatResponse> & {
        error?: string;
      };

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: "assistant",
            text:
              data.error ??
              "Copilot temporarily unavailable. Check GEMINI_API_KEY or Vertex AI auth.",
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: (data.reply ?? "Jawab hasil nahi ho saka.").replaceAll("**", ""),
          provider: data.provider,
          journey: askedPlan ?? undefined,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text:
            err instanceof Error
              ? err.message
              : "Network error contacting /api/chat.",
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {!hideTriggerButton && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-ok/40 bg-ok/10 px-4 py-2 text-xs font-semibold text-ok shadow-lg transition hover:bg-ok/15 active:scale-[0.97] sm:text-sm"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>Ask the assistant</span>
        </button>
      )}

      {mounted
        ? createPortal(
            <AnimatePresence>
              {open && (
                <div className="fixed inset-0 z-[1200] flex justify-end bg-black/50">
                  <div
                    className="flex-1"
                    onClick={() => setOpen(false)}
                    aria-hidden="true"
                  />
                  <motion.section
                    role="dialog"
                    aria-modal="true"
                    aria-label="Trip assistant"
                    initial={shouldReduceMotion ? false : { opacity: 0, x: 40 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={
                      shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: 40 }
                    }
                    transition={{ type: "spring", stiffness: 380, damping: 36 }}
                    className="flex h-[100dvh] max-h-[100dvh] w-full max-w-md flex-col border-l border-line bg-panel shadow-2xl"
                  >
                    <header className="flex items-center justify-between border-b border-line px-4 py-3.5 sm:px-5">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ok/10 text-ok">
                          <Bot className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <div>
                          <h2 className="text-sm font-bold text-ink">
                            Trip assistant
                          </h2>
                          <p className="text-[11px] text-muted">
                            Roman Urdu or English
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOpen(false)}
                        aria-label="Close Copilot"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted transition hover:bg-inset hover:text-ink"
                      >
                        <X className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </header>

                    {messages.length === 1 && (
                      <div className="border-b border-line bg-paper px-4 py-3">
                        <p className="mb-2 text-[11px] font-medium text-muted">
                          Try asking
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_PROMPTS.map((prompt) => (
                            <button
                              key={prompt}
                              type="button"
                              onClick={() => sendQuery(prompt)}
                              disabled={sending}
                              className="min-h-[38px] rounded-xl border border-line bg-inset px-2.5 py-1.5 text-left text-[11px] text-ink transition hover:border-ok/50 hover:bg-inset disabled:opacity-50"
                            >
                              <MessageSquare
                                className="mr-1 inline h-3 w-3 text-ok"
                                aria-hidden="true"
                              />
                              {prompt}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex-1 space-y-3 overflow-y-auto p-4">
                      {messages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`flex ${
                            msg.role === "user"
                              ? "justify-end"
                              : "justify-start"
                          }`}
                        >
                          <div
                            className={`max-w-[88%] rounded-lg px-3.5 py-2.5 text-sm leading-relaxed ${
                              msg.role === "user"
                                ? "bg-ok font-medium text-on-accent"
                                : "border border-line bg-inset text-ink"
                            }`}
                          >
                            <p className="whitespace-pre-wrap">{msg.text}</p>
                            {msg.journey && (
                              <div className="mt-3 space-y-1.5 border-t border-line pt-3">
                                {msg.journey.legs.map((leg) => (
                                  <LedBoard
                                    key={leg.routeId}
                                    routeId={leg.routeId}
                                    headsign={leg.headsign}
                                    className="w-full"
                                  />
                                ))}
                                {msg.journey.transfer && (
                                  <p className="text-warn">
                                    {msg.journey.transfer.instruction}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                      {sending && (
                        <div className="flex items-center gap-2 text-xs text-muted">
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin text-ok"
                            aria-hidden="true"
                          />
                          <span>Checking live buses…</span>
                        </div>
                      )}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void sendQuery(input);
                      }}
                      className="flex items-center gap-2 border-t border-line bg-paper p-3 pb-5 sm:pb-3"
                    >
                      <input
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="Ask in Roman Urdu or English..."
                        className="min-h-[44px] flex-1 rounded-xl border border-line bg-panel px-3 py-2 text-base text-ink placeholder:text-muted focus:border-ok focus:outline-none sm:text-sm"
                      />
                      <button
                        type="submit"
                        disabled={sending || !input.trim()}
                        aria-label="Send query"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ok text-on-accent transition hover:bg-ok active:scale-[0.97] disabled:opacity-40"
                      >
                        <Send className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </form>
                  </motion.section>
                </div>
              )}
            </AnimatePresence>,
            document.body
          )
        : null}
    </>
  );
}
