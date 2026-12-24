# AGENTS.md — Master Context & Architecture Blueprint
**Project:** CodeStorm BRT & Peoples Bus EV Karachi (`codestorm-brt-khi-26`)
**Event:** CodeStorm Hack Day Karachi (12-Hour Overnight Sprint — 8:00 AM Judging)
**Active Agents:** Google Antigravity + Claude Code + OpenAI Codex CLI

> **SINGLE SOURCE OF TRUTH:** Every AI agent operating in this workspace MUST read and strictly follow this file before creating, modifying, or deleting any code. Do NOT create separate `CLAUDE.md` or duplicate spec files.

---

## 1. Product Vision & Core Karachi Problem We Solve
Karachi’s **Peoples Bus Service Electric Fleet (`EV-1` to `EV-5`)** and **BRT Green Line** commuters, drivers, and conductors face three daily operational failures:
1. **Depot Grid & Charging Outages:** EV hubs like **Mehran Depot (Malir)** experience K-Electric power disruptions or charger queues, stranding low-battery EVs or forcing unannounced diesel/hybrid swaps.
2. **Fragmented Cash vs. Digital Ticketing:** Peoples Bus EVs rely heavily on manual cash tickets (`Rs. 80` / `Rs. 120`), disconnected from the Green Line BRT **Breeze Card** and digital QR wallets.
3. **Zero Live Telemetry & Language-Accessible Alerts:** Commuters standing at stops have no real-time visibility into bus crowd capacity, battery-induced detours, or Roman Urdu commute guidance.

**Our Solution:** A unified, real-time **4-Role Transit Operating System** (Next.js PWA + Firebase Blaze + Google Cloud Vertex AI) where actions by the **Depot Admin**, **Driver**, and **Conductor** sync instantaneously (<1.5s) to **Commuters** across Karachi.

---

## 2. Tech Stack & Cloud Infrastructure (Locked)
- **Frontend:** Next.js (App Router), React, TypeScript (strict), Tailwind CSS, Framer Motion, `lucide-react`.
- **Maps:** `leaflet` + `react-leaflet` using OpenStreetMap tiles (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`).
  - **CRITICAL SSR RULE:** NEVER import `leaflet` or `react-leaflet` directly into Server Components or top-level client files without `next/dynamic(..., { ssr: false })` + `leaflet/dist/leaflet.css`.
- **Backend & Realtime DB:** Firebase Web SDK v11+ (`codestorm-brt-khi-26`, upgraded to **Firebase Blaze** via Google Cloud Event Credits `015E3D-19F3E5-EE7D5A`).
  - **Auth:** Firebase Authentication (Email/Password + 1-Click Anonymous Guest Judge Login).
  - **Database:** Cloud Firestore (Native Mode) with `persistentLocalCache({ tabManager: persistentMultipleTabManager() })` for offline bus-stop resilience.
  - **Architecture Discipline:** Keep backend logic clean inside Next.js `app/api/*/route.ts` and client Firestore `onSnapshot` hooks. Do NOT introduce unnecessary Cloud Functions, SMS/Phone Auth, or Cloud Storage buckets unless explicitly added in Section 8.
- **AI Layer (`app/api/chat/route.ts`):** `@google/genai` using **`gemini-4-hydrogen`**.
  - Dual-mode support: Uses **Google Cloud Vertex AI** (`project: "codestorm-brt-khi-26"`) when `GOOGLE_GENAI_USE_VERTEXAI="true"`, with automatic fallback to `process.env.GEMINI_API_KEY`.
  - Injects live Firestore JSON state (`buses`, `routes`, `chargingDepots`) directly into the system prompt for accurate **Roman Urdu + English** answers.

---

## 3. Karachi Transit Domain Rules (Authentic Local Data)
- **Primary Demo Routes:**
  - **`EV-1`:** Malir Cantt -> Tank Chowk -> Model Colony -> Airport / Colony Gate -> Drigh Road -> Karsaz -> Nursery -> FTC -> Metropole -> Dolmen Mall Clifton.
  - **`EV-3`:** Malir Cantt Check Post 5 -> Safoora Chowrangi -> NIPA -> Gulshan Chowrangi -> Hasan Square -> PIB Colony -> Gurumandir -> Numaish.
- **Charging Depots (Grid vs. Solar Resilience):**
  - **Mehran Depot (Malir):** Primary EV hub (simulates `KE_Grid` <-> `Offline` outage states).
  - **Backup Solar Hubs** (e.g., Bahria / Clifton / UP More Solar Fast-Charge Hubs): Provide `Solar_Backup` fallback when KE Grid drops.
- **Official SMTA EV Distance-Based Fares:**
  - **`Rs. 80`** — Journeys up to 15 km (`<= 15 km`).
  - **`Rs. 120`** — Journeys above 15 km (`> 15 km`).
- **Unified Payment Modes:** `"Cash" | "QR_Wallet" | "Breeze_Card_Tap"` (bridging Peoples Bus EVs with Green Line's Breeze Card ecosystem).

---

## 4. Core Feature Matrix (The 4 Connected Roles + Judge Switcher)

### Global UI: Floating Judge Role Switcher (`components/ui/JudgeRoleSwitcher.tsx`)
- Persistent, sleek floating top/bottom pill visible across all views.
- Lets hackathon judges jump in 1 tap between **Commuter (`/app`)**, **Driver (`/driver`)**, **Conductor (`/conductor`)**, and **Depot Admin (`/depot`)** without logging out, displaying live sync status and active role badge.

### Role 1: Commuter Portal (`app/app/page.tsx`)
- **Live OSM Transit Map:** Smooth moving EV markers (`EV-1`, `EV-3`), stop pins, route polylines, and active detour banners.
- **Live Bus Cards:** Real-time crowd badge (`Seats Available` green / `Standing Only` amber / `Bus Full` red), EV battery health badge, ETA, and hybrid-fallback indicator.
- **Stop-to-Stop Fare & Digital Pass:** Select origin/destination -> auto-calculates `Rs. 80` or `Rs. 120` based on `kmFromOrigin` difference + displays scannable Commuter QR / Breeze digital balance.
- **AI Commute Copilot Drawer:** Chat assistant answering natural Roman Urdu & English queries (*"Malir Halt se FTC jana hai, EV-1 mein jagah hai aur kitna kiraya lagega?"*) grounded in live Firestore state.

### Role 2: Driver Cockpit (`app/driver/page.tsx`)
- **High-Contrast Transit Cockpit UI:** Large glanceable speed/stop progression, current route (`EV-1`/`EV-3`), battery percentage gauge, and estimated range in km.
- **<25% Low-Battery Emergency & Haversine Charger Routing:**
  - Automatically triggers a high-priority visual alert when `batteryPercent < 25`.
  - Uses `lib/haversine.ts` to rank all `chargingDepots` in real time, filtering out `powerSource === "Offline"` or `availableChargers === 0`.
  - Highlights `Solar_Backup` hubs automatically when Mehran Depot hits a K-Electric outage, allowing 1-tap **"Reserve Charger & Reroute"** (`availableChargers - 1`, `activeStatus: "charging_needed"`).

### Role 3: Conductor POS Dashboard (`app/conductor/page.tsx`)
- **Thumb-First Rapid Ticketing Pad:** Select `From Stop` & `To Stop` (auto-locks `Rs. 80` <=15 km or `Rs. 120` >15 km) or 1-tap quick-tier buttons.
- **3-Mode Payment Execution:**
  - `Cash` (instant digital log + receipt counter),
  - `QR_Wallet` (simulated/quick commuter wallet deduction),
  - `Breeze_Card_Tap` (1-tap NFC/card bridge animation).
- **Live Crowd Capacity Toggle:** Giant 3-state tactile switch (`seats_available` | `standing` | `full`) that updates `buses/{busId}` immediately on the Commuter map.
- **Shift Revenue & Ticket Feed:** Live counter of tickets issued, total PKR collected, and cash vs. digital breakdown.

### Role 4: Depot Admin & Live Judge Simulator (`app/depot/page.tsx`)
- **Mehran Depot Grid Outage Simulator:** 1-click toggle between `KE_Grid`, `Solar_Backup`, and `Offline` to demonstrate live Driver rerouting in front of judges.
- **Live Fleet Telemetry Controls:** Play/Pause 1500ms automated GPS bus movement loop along `EV-1`/`EV-3` stops, drag battery % slider (e.g., drop `EV-1-01` from `68%` -> `19%`), and dispatch a `Hybrid Fallback Bus`.
- **1-Click "Reset Demo Database" Button:** Calls `resetDemoFirestore()` from `lib/seedData.ts` to restore pristine demo data in 2 seconds before any judge pitch.

---

## 5. Canonical Data Contracts (`types/transit.ts`)
All agents MUST import types from `types/transit.ts` and read/write ONLY to collections `users`, `buses`, `routes`, `chargingDepots`, and `tickets`. Never invent duplicate interfaces or rename fields:

- `UserRole`: `"commuter" | "driver" | "conductor" | "depot_admin"`
- `CrowdStatus`: `"seats_available" | "standing" | "full"`
- `BusActiveStatus`: `"on_route" | "charging_needed" | "fallback_dispatched" | "maintenance"`
- `DepotPowerSource`: `"KE_Grid" | "Solar_Backup" | "Offline"`
- `PaymentMethod`: `"Cash" | "QR_Wallet" | "Breeze_Card_Tap"`
- `FareAmountPKR`: `80 | 120`
- *(Note: In `TransitRoute`, ensure `stops` is typed as `RouteStop[]`).*

---

## 6. Single-Agent Full-Stack Ownership (Override Active)
> **ARCHITECTURAL OVERRIDE:** Single-agent full-stack ownership is active. **Google Antigravity** owns 100% of this repository (`lib/*`, `hooks/*`, `context/*`, `types/*`, `components/*`, `app/*`, `firestore.rules`) across Backend, Realtime Firestore, Vertex AI, and Frontend UI. Do NOT run `npm install` unless a package is genuinely missing from `package.json`.

---

## 7. Safety, Performance & Rollback Guardrails
1. **Git Protection:** NEVER execute `git reset --hard`, `git checkout -- .`, `git push --force`, or `rm -rf`.
2. **Protected Files:** NEVER overwrite `.env.local` or `AGENTS.md` without explicit developer instruction.
3. **Listener Cleanup:** Every Firestore `onSnapshot` or `setInterval` simulator loop MUST return a proper `unsubscribe()` / `clearInterval()` cleanup inside `useEffect`.
4. **GPS Write Throttle:** Keep automated GPS simulator writes at `>= 1500ms` so UI animations stay smooth without spamming Firestore writes.
5. **Compile Check:** Run `npx tsc --noEmit` after completing your assigned task and resolve all type errors in your owned files before finishing.

---

## 8. Modular Expansion Backlog (Plug-In Slot for New Ideas)
> **Rule for Agents:** Do NOT build items in `CANDIDATE` status automatically. Only implement an expansion module when the developer moves it to `ACTIVE` and assigns an owner!

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
