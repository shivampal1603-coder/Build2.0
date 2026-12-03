# TrafficSense AI — Panel Presentation & Technical Explanation Guide

**Project:** TrafficSense AI (Smart Traffic Management System — `Build2.0`)  
**Domain:** AI-Driven Predictive Traffic Management, Hazard Fusion & Dynamic Safe Routing for Indian Cities  
**Stack:** React 18, Vite 6, Tailwind CSS v4, Framer Motion, Leaflet (`react-leaflet`), ONNX Runtime Web (`onnxruntime-web`), Python / FastAPI / YOLO + ByteTrack + XGBoost (`ml-service`)

---

## 1. 30-Second Elevator Pitch (Opening Statement)

> *"TrafficSense AI is a real-time civic traffic intelligence and dynamic safe-routing platform built specifically for Indian cities. Unlike standard navigation apps that only optimize for shortest distance or historical speed, TrafficSense AI fuses **live computer-vision traffic camera feeds**, **real-time Open-Meteo weather hazards**, and **civic disruptions** (accidents, waterlogging, road works, protests, and rallies) into a `0–100` Route Risk Score—automatically rerouting drivers around danger zones while giving traffic police a live Control Room to detect incidents and dispatch response units."*

---

## 2. Problem Statement (Why This Matters in India)

1. **Fragmented Signals:** Standard maps miss hyper-local Indian disruptions such as sudden waterlogging, unscheduled protests, festive/official rallies, and sudden lane stalls.
2. **Weather & Visibility Blind Spots:** Heavy monsoon rain, fog, and low visibility sharply increase accident risk and travel time, yet are rarely factored into route risk scoring.
3. **Reactive Control Rooms:** Traffic police often learn about bottlenecks late and lack a unified view that connects camera-level AI detection directly to commuter rerouting and priority unit dispatch.

---

## 3. System Architecture Overview

The repository is organized into two working subsystems:

### A. Interactive Web Application (`frontend/`) — Zero-API-Key Browser Platform
Runs immediately in any browser with **zero paid API keys** and **no mandatory backend setup**:

| Layer | File(s) | Responsibility |
| :--- | :--- | :--- |
| **Live Weather** | `src/services/weatherApi.js` | Queries **Open-Meteo** (`api.open-meteo.com`) for live temperature, rain (mm), wind speed (km/h), visibility (km), and a 6-hour forecast in `Asia/Kolkata`. |
| **Geocoding & Road Routing** | `src/services/geoRoutingApi.js` | Queries **OpenStreetMap Nominatim** (`countrycodes=in`) for any Indian city/place search + reverse geocoding, and **OSRM** (`router.project-osrm.org`) for real road-following routes and alternatives. |
| **Traffic Camera AI Adapter** | `src/services/trafficDetector.js` | Plug-and-play inference wrapper supporting local `.onnx` models via `onnxruntime-web` (`/models/traffic_detector.onnx`), an optional REST inference endpoint, or the built-in live CCTV sample feed & uploaded image/video canvas analyzer. |
| **Risk & Detour Engine** | `src/engine/routeRiskEngine.js` | Deterministic multi-parameter risk scorer (`0–100`), Haversine / equirectangular point-to-polyline hazard intersection detector, and perpendicular detour waypoint generator. |
| **Dark Glassmorphism UI** | `src/App.jsx`, `src/components/*`, `src/index.css` | Full-viewport dark OpenStreetMap cartography (`tile.openstreetmap.org` with dark navigation filter), dual-layer route casings, pulsing hazard radar rings, `framer-motion` transitions, and all-age-friendly high-contrast typography (`14px+` body, `16px` inputs, `JetBrains Mono` tabular numbers). |

### B. Python ML & Video Pipeline (`ml-service/`)
- **FastAPI Backend (`ml-service/app/main.py` & `pipeline.py`):** Runs a background `TrafficPipeline` combining **YOLO** vehicle detection, **ByteTrack** multi-object tracking, and an **XGBoost** congestion forecaster (`ml-service/app/ml/congestion.py`).
- **Measured Congestion Model Performance (`metrics_congestion.json`):** XGBoost achieved **MAE 2.28 / RMSE 3.02**, outperforming the time-of-day baseline (**MAE 2.42 / RMSE 3.29**).
- **Thread-Safe Operations & Tests:** Protected shared pipeline state (`rain_mm`, `history`) with locks, added atomic event persistence (`data/events.json`) with midnight-rollover handling, and verified with `unittest` (`ml-service/tests/test_app.py`, 5 tests passing).

---

## 4. How the AI & Risk Engine Work Together (Technical Deep-Dive)

### Step 1: Traffic Detection (`trafficDetector.js`)
- Accepts either:
  1. A local **ONNX model** in `frontend/public/models/traffic_detector.onnx` running client-side via WebAssembly (`onnxruntime-web`),
  2. A custom **REST endpoint** (e.g., FastAPI/YOLO server), or
  3. The **built-in live camera feed / canvas pixel analyzer** (works out of the box on sample feeds `CAM-01`, `CAM-04`, `CAM-09` or any uploaded traffic image/video).
- Outputs structured telemetry:
  - `vehicleCount`
  - `density`: `Low` (< 12), `Moderate` (12–21), or `Heavy` (22+)
  - `accidentFlag` and `suddenStopFlag`

### Step 2: Point-to-Polyline Hazard Intersection (`routeRiskEngine.js`)
- Every active disruption has `(lat, lon)` and a configurable `radiusMeters` (`200m–3000m`).
- Using local equirectangular projection (`pointToSegmentMeters`), the engine measures the exact minimum distance from each hazard center to every segment of an OSRM route polyline.
- If `distance <= radiusMeters`, the route is flagged as **compromised**.

### Step 3: Multi-Parameter Risk Fusion (`0–100` Score & ETA Penalty)
The engine fuses three live signals:
1. **Active Map Disruptions** across 5 categories:
   - `Accident` (base risk 34, delay factor 0.48)
   - `Protest / Blockade` (base risk 32, delay factor 0.55)
   - `Environment Emergency` — urban flooding / dense smog (base risk 28, delay factor 0.36)
   - `Festive / Official Rally` (base risk 24, delay factor 0.35)
   - `Road Condition` — construction / damaged road (base risk 22, delay factor 0.30)
   - Scaled by severity (`Low` 0.65×, `Moderate` 1.0×, `Critical` 1.45×).
2. **Open-Meteo Weather Hazards:**
   - Rain (`>= 1.5 mm` or `>= 7 mm`)
   - Low visibility (`<= 4.0 km` or `<= 1.5 km`)
   - High wind (`>= 40 km/h`)
3. **Live Camera AI Density & Flags:**
   - `Low` (+2), `Moderate` (+9, +10% delay), `Heavy` (+18, +24% delay), plus `+12` risk if `accidentFlag` is true.

### Step 4: Automatic Detour Generation
- Routes are ranked by safety first (non-compromised over compromised), then by combined adjusted ETA + risk cost.
- If **all** standard OSRM routes still pass through a hazard radius, `computeDetourWaypoint()` calculates a perpendicular waypoint outside `hazard.radiusMeters * 1.45` (minimum `900m`) and queries OSRM again to generate an **AI Detour Safe Route**.

---

## 5. Live Demo Script for the Panel (3–4 Minutes)

1. **Top Bar & Any-City Support:**
   - Show the **Indian City Switcher** (Delhi, Bengaluru, Mumbai, Greater Noida, Pune, Hyderabad) and search any Indian town via **Nominatim**.
   - Click the **Open-Meteo Weather Pill** to show live temperature, rain, visibility, wind, and the 6-hour outlook.
2. **Driver View (Commuter Experience):**
   - Show the Origin & Destination search + one-click **Swap** and **Crosshair Map Pin** tool.
   - Point out the **Direct Route** (dashed red/slate) passing near an active hazard vs. the **AI Recommended Safe Route** (solid emerald green) with exact **Risk Score (`0–100`)**, **Adjusted ETA**, **Penalty (+min)**, and **Risk Fusion Breakdown** (Camera AI + Weather + Disruptions).
   - Point out the dismissible **Live Alert Toast** in the top-right with **Center Map**.
3. **Switch to Control Room View (Police / Operations):**
   - Demonstrate the **Traffic Camera AI Feed**: switch from `CAM-04` to `CAM-09 · Gridlock + Stall` (or upload a traffic photo/video) and click **Broadcast Alert & Reroute** to inject a live alert.
   - Demonstrate the **Disruption & Event Dispatcher**: click **Pin on Map**, drop a marker on a road, choose e.g. *Environment Emergency* or *Protest*, adjust the radius slider (`200m–3000m`), and click **Log Active Disruption** — watch the Driver route recalculate automatically.
   - Click **Dispatch Unit** on any active incident to compute the fastest OSRM priority response route (cyan dashed line) and unit ETA.

---

## 6. Honest Engineering Notes & Panel Q&A Prep

**Q: Why did you use a deterministic risk engine alongside an ML traffic detector instead of one giant black-box model?**  
*A:* Real-time civic events (protests, rallies, road closures) and live weather thresholds are discrete operational rules where explainability matters. Combining a trained computer-vision detector for camera feeds with a transparent, weighted risk-fusion engine gives officers and drivers an exact breakdown (`Camera AI + Weather + Disruptions`) rather than an unexplainable number.

**Q: Does this require paid API keys like Google Maps?**  
*A:* No. The frontend runs on 100% free, zero-key public services: OpenStreetMap tiles, Nominatim geocoding, OSRM routing, and Open-Meteo weather.

**Q: How do you plug in a custom trained YOLO/traffic model?**  
*A:* Drop the exported `.onnx` model into `frontend/public/models/traffic_detector.onnx` (loaded automatically via `onnxruntime-web`) or enter a FastAPI/REST inference URL in the Control Room's **Model Hook** setting.

**Q: What are the current limitations / next steps?**  
*A:*
- Public Nominatim and OSRM endpoints have rate limits under heavy concurrent load; production deployment would use self-hosted OSRM/Nominatim instances.
- In `ml-service/`, the core FastAPI + YOLO + XGBoost pipeline is implemented and unit-tested, while `gateway/` and several `ml-service/app/` router/risk sub-modules remain empty scaffolds for future microservice expansion.
