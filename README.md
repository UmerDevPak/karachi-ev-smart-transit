# Electrified Smart Transport — Karachi EV & BRT Transit OS

**Live Production App:** https://karachi-ev-smart-transit.vercel.app  
**Event:** CodeStorm Hack Day Karachi 2026 (MLH × Saylani IT)  
**Track:** Safar Saathi – Smart Transportation & Best Use of the Google Gemini API

---

## Problem Statement

Karachi's **Peoples Bus Service Electric Fleet (`EV-1`, `EV-3`)** and **BRT Corridors (`GRN-1` Green Line, `RED-1` Red Line)** face four daily operational failures:

1. **Depot Grid & Charging Outages:** EV hubs such as **Mehran Depot (Malir)** experience K-Electric power disruptions and charger queues, risking stranded low-battery EVs (`<25%`) without automated solar-backup rerouting.
2. **Fragmented Multi-Line Trips & Ticketing:** Riders transferring across Peoples Bus EVs and BRT corridors face separate cash tickets (**Rs. 80** up to 15 km, **Rs. 120** above 15 km), disconnected from Green Line's **Breeze Card**, digital QR passes, and auditable **Student (50% off)** / **Disability (free)** concession subsidies.
3. **Zero Live Telemetry & Language Barriers:** Commuters waiting at stops lack real-time visibility into passenger load (`60` capacity: `40` seated + `20` standing), **reserved women's seats (`12`)**, traffic/construction delays, or Roman Urdu commute guidance.
4. **Uncoordinated Last-Mile Family Pickups:** Students and late commuters have no zero-login way to alert family members automatically when their bus approaches their pickup stop.

---

## Proposed Solution

**Electrified Smart Transport** is a unified, real-time **4-Role Transit Operating System** built with **Next.js 16 (App Router)**, **Firebase / Cloud Firestore** (offline multi-tab cache), **Leaflet + OpenStreetMap**, and **Google Gemini AI**. Every action taken by a **Depot Admin**, **Driver**, or **Conductor** syncs instantaneously (`<1.5s`) to **Commuters** and **Relatives** across Karachi.

### 4-Role Architecture & Key Features

| Surface | Route | Core Capabilities |
| :--- | :--- | :--- |
| **Commuter Portal** | `/app` | Dark-mode live EV/BRT map (`EV-1`, `EV-3`, `GRN-1`, `RED-1`), **2-Bus Smart Journey Planner** (`planSmartJourney`) with unified QR boarding passes, **Safar-Guard** pickup link generator, **Dec 2026 Karachi BRT Construction Tracker** (Green Line Phase 2, Red Line, Yellow Line), **GreenMiles 10-Ride Weekly Fare Cap**, and **Roman Urdu + English Gemini Copilot**. |
| **Zero-Login Relative Radar** | `/track/[tripId]` | Public pickup tracker (demo: `/track/demo-trip-01`) with live map focus, 3-stage dynamic pickup alerts (`aboard` → `approaching_pickup` with Web Audio chime at `<=2` stops → `arrived`), 1-tap guardian replies (*On My Way*, *Waiting at Stop Gate*, *Running 3m Late*), and Safe Pickup confirmation. |
| **Driver Cab** | `/driver` | High-contrast EV battery dial, wheelchair ramp alerts for disability pass holders, 1-tap traffic broadcasting (`Clear` / `Moderate +5m` / `Heavy Gridlock +12m`), and automatic **`<25%` Low-Battery Emergency Routing** using Haversine distance to filter out offline KE-grid depots and prioritize active `Solar_Backup` fast-charge hubs. |
| **Conductor POS** | `/conductor` | Thumb-first SMTA ticketing (`Rs. 80` <=15 km / `Rs. 120` >15 km) across `Cash`, `QR_Wallet`, and `Breeze_Card_Tap`, Student 50% & Disability Free concessions, 4-char QR Boarding Pass stamping across transfer legs, `-1 Passenger Exit`, and live crowd status controls. |
| **Depot Control & Simulator** | `/depot` | 1-click K-Electric outage simulator (`KE_Grid` / `Solar_Backup` / `Offline`), 1.5s automated GPS fleet movement loop, per-bus battery sliders, Hybrid Fallback dispatch, live concession **Subsidy Ledger**, and 1-click **Reset Demo Data**. |

---

## 60-Second Judge Walkthrough

1. Open **`/depot`** and click **Reset demo data** to load all 4 lines (`EV-1`, `EV-3`, `GRN-1`, `RED-1`), 12 live buses, and 4 charging depots; toggle **Mehran Depot (Malir)** to `Offline` and click **Start moving buses**.
2. Switch to **`/driver`** via the top bar: `EV-1-01` (`<25%` battery) triggers the **Critical Low Battery** alert and ranks `Solar_Backup` hubs first — click **Reserve Charger & Reroute**.
3. Switch to **`/app`**: click **Simulate GPS: Nazimabad** → destination **Dolmen Mall Clifton** to see a 2-bus transfer itinerary (`GRN-1` + `EV-1`), click **Get QR pass**, activate **Safar-Guard** to open `/track/[tripId]`, and ask the **Trip assistant** in Roman Urdu (*"Nazimabad se Clifton kaise jaun?"*).
4. Switch to **`/conductor`**: stamp the Rider's QR pass in **Passes to check** and sell a **Cash** or **Breeze Card** ticket to watch live passenger count and the **Subsidy Ledger** update immediately.

---

## Tech Stack

- **Frontend:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, Framer Motion, Lucide Icons, `qrcode.react`
- **Maps:** Leaflet & `react-leaflet` with OpenStreetMap dark-styled tiles (`next/dynamic` SSR-safe)
- **Backend & Realtime DB:** Firebase Web SDK v13 (Anonymous Guest Judge + Email/Password Auth, Cloud Firestore Native mode with multi-tab offline persistence & strict schema `firestore.rules`)
- **AI Layer:** `@google/genai` (Vertex AI + Gemini API dual-mode with deterministic Roman Urdu/English production fallback in `app/api/chat/route.ts`)
- **Hosting:** Vercel Production (`https://karachi-ev-smart-transit.vercel.app`)
