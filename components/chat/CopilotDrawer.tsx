"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Bot, Loader2, MessageSquare, Send, Sparkles, X } from "lucide-react";
import type {
  BusTelemetry,
  ChargingDepot,
  CommuterPerksContext,
  CopilotChatResponse,
  TransitRoute,
} from "@/types/transit";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  provider?: string;
}

const QUICK_PROMPTS = [
  "Karsaz se Clifton EV-1 mein kitni seats aur women seats khali hain?",
  "University Rd pe EV-3 ka traffic delay aur Red Line BRT kab complete hoga?",
  "Green Line Phase 2 aur Yellow Line Jam Sadiq Bridge ka latest status kya hai?",
  "Mera weekly fare cap aur GreenMiles discount kitne rides pe unlock hoga?",
] as const;

interface CopilotDrawerProps {
  buses: BusTelemetry[];
  routes: TransitRoute[];
  chargingDepots: ChargingDepot[];
  commuterPerks?: CommuterPerksContext;
  externalOpen?: boolean;
  onExternalOpenChange?: (open: boolean) => void;
  hideTriggerButton?: boolean;
}

export default function CopilotDrawer({
  buses,
  routes,
  chargingDepots,
  commuterPerks,
  externalOpen,
  onExternalOpenChange,
  hideTriggerButton = false,
}: CopilotDrawerProps) {
  const shouldReduceMotion = useReducedMotion();
  const [internalOpen, setInternalOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Assalam-o-Alaikum! Main Karachi EV Transit Copilot hoon. Live passenger count, women seats, traffic delays, GreenMiles 50% fare cap, ya Green/Red/Yellow Line BRT construction status ke baare mein Roman Urdu ya English mein poochein.",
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
          text: data.reply ?? "Jawab hasil nahi ho saka.",
          provider: data.provider,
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
          className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-300 shadow-lg transition hover:bg-emerald-500/25 active:scale-[0.97] sm:text-sm"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>AI Commute Copilot</span>
        </button>
      )}

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-[1200] flex justify-end bg-slate-950/75 backdrop-blur-sm">
            <div
              className="flex-1"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-label="Karachi EV AI Commute Copilot"
              initial={shouldReduceMotion ? false : { opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: 40 }}
              transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
              className="flex h-[100dvh] max-h-[100dvh] w-full max-w-md flex-col border-l border-white/10 bg-slate-900 shadow-2xl"
            >
              <header className="flex items-center justify-between border-b border-white/10 px-4 py-3.5 sm:px-5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                    <Bot className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-white">
                      Roman Urdu &amp; English Copilot
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Live Telemetry + Dec 2026 BRT Tracker + Perks
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close Copilot"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </header>

              <div className="border-b border-white/10 bg-slate-950/50 px-4 py-3">
                <p className="mb-2 text-[11px] font-medium text-slate-400">
                  Quick Karachi Judge Prompts
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendQuery(prompt)}
                      disabled={sending}
                      className="min-h-[38px] rounded-xl border border-white/10 bg-slate-800/80 px-2.5 py-1.5 text-left text-[11px] text-slate-200 transition hover:border-emerald-500/50 hover:bg-slate-800 disabled:opacity-50"
                    >
                      <MessageSquare
                        className="mr-1 inline h-3 w-3 text-emerald-400"
                        aria-hidden="true"
                      />
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${
                      msg.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        msg.role === "user"
                          ? "bg-emerald-500 font-medium text-slate-950"
                          : "border border-white/10 bg-slate-800/90 text-slate-100"
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                      {msg.provider && (
                        <p className="mt-1 font-mono text-[10px] text-emerald-300/80">
                          via {msg.provider}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
                {sending && (
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin text-emerald-400"
                      aria-hidden="true"
                    />
                    <span>Checking live EV-1 / EV-3 &amp; BRT status...</span>
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendQuery(input);
                }}
                className="flex items-center gap-2 border-t border-white/10 bg-slate-950/80 p-3 pb-5 sm:pb-3"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask in Roman Urdu or English..."
                  className="min-h-[44px] flex-1 rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  aria-label="Send query"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-400 text-slate-950 transition hover:bg-emerald-300 active:scale-[0.97] disabled:opacity-40"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            </motion.section>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
