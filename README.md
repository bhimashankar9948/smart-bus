# Smart Public Bus Information Platform (Student-Focused)

A production-grade, real-time public transit and crowd-intelligence platform tailored for university students, daily commuters, transit drivers, and transit authorities in **Kakinada, Andhra Pradesh**.

---

## 🌟 Key Functional Features across Phases 1–12

- 🗺️ **Live GPS Vehicle Radar:** Real-time bus marker tracking along campus routes in Kakinada, AP (2.5s update cadence).
- ⏱️ **Next Available Bus on Same Route:** Dynamic countdown timers and route status for upcoming fleet vehicles.
- ⚖️ **Current vs Next-Bus Comparison:** Side-by-side card comparing ETA, occupancy %, standalone seat counts, AC status, and comfort score.
- 💡 **Smart Bus Recommendation:** Proactive decision engine (`TAKE_CURRENT_BUS` vs `WAIT_FOR_NEXT_BUS`) advising students on travel comfort.
- 💺 **Standalone Seat Availability:** Explicit estimated seat counts and standing space gauges decoupled from overall occupancy.
- 👥 **Anonymous Aggregated Demographics:** Statistical percentage of women and student passengers (strictly anonymous, privacy-first).
- 🏷️ **Data-Source Transparency:** Every metric explicitly tagged (`[SIMULATED DATA]`, `[SIMULATED TELEMETRY]`, `[HISTORICAL_PREDICTED]`, `[DRIVER REPORTED]`, `[PASSENGER CROWDSOURCED]`).
- 🎯 **Crowd Confidence Score:** Dynamic confidence rating (0–100%) based on sample size and freshness.
- ⭐ **5-Category Bus Condition Assessment:** Individual ratings for Cleanliness, Seats, Fans/AC, Windows, and Lighting -> Composite VCI.
- ⚠️ **Instant Incident & Breakdown Alerts:** Immediate awareness for commuter safety with verification tiers (`[UNVERIFIED]`, `[COMMUNITY_CORROBORATED]`, `[OFFICIAL_CONFIRMED]`).
- 🏠 **Home-to-College Saved Commute & Departure Alarms:** 1-tap quick access for daily student routines (Bhanugudi Junction ➔ JNTUK North Campus).
- 📊 **24-Hour Historical Crowd Prediction:** Rule-based day-of-week and time-of-day campus rush models stamped with `[HISTORICAL_PREDICTED]`.
- 🛠️ **Transit Authority & Admin Command Center:** Fleet monitoring, Bus & Route management, review moderation queue, transit analytics, and audit logs.
- 🔒 **Real Authentication & 5-Role RBAC:** Bcrypt password hashing, signed JWT tokens, SQLite database via Prisma, and 5 distinct roles (`STUDENT`, `DRIVER`, `CONDUCTOR`, `TRANSIT_AUTHORITY`, `ADMIN`).
- 🛡️ **Production Security & Error Isolation:** Express request body limits (`512kb`), production error masking (no stack trace leaks), React `ErrorBoundary` wrappers, and stale telemetry disconnect alerts ($>30\text{s}$).
- 🐳 **Docker Containerization & Health Probes:** Multi-stage Dockerfiles, Nginx SPA static server, `docker-compose.yml`, liveness probe (`/api/health/live`), readiness probe (`/api/health/ready`), and OpenAPI 3.0 documentation (`/api/docs/openapi.json`).

---

## 📁 Project Structure

```
smart-bus/
├── docker-compose.yml        # Multi-container production orchestrator
├── README.md                 # Complete platform documentation
├── package.json              # Monorepo root orchestrator with concurrently
├── docs/
│   ├── DEPLOYMENT.md         # Production deployment, architecture & troubleshooting
│   └── OPENAPI_SPECIFICATION.json # OpenAPI 3.0.3 specification
│
├── client/                   # Frontend (React 18 + Vite + TypeScript + Tailwind CSS)
│   ├── Dockerfile            # Multi-stage production Nginx Alpine container
│   ├── nginx.conf            # Nginx reverse proxy with gzip, caching, & SPA routing
│   ├── .env.example          # Frontend development template
│   ├── .env.production.example # Frontend production template
│   ├── src/
│   │   ├── main.tsx          # React root mount
│   │   ├── App.tsx           # Main application shell with ErrorBoundary & view router
│   │   ├── context/          # Authentication & user profile context
│   │   ├── services/         # REST API wrapper (with 401 handler) & Socket.io client
│   │   └── components/       # Component modules (map, transit, recommendation, feedback, personalization, prediction, admin, auth, common)
│
└── server/                   # Backend (Node.js + Express + TypeScript + Socket.io + Prisma)
    ├── Dockerfile            # Multi-stage production Node.js 22 Alpine container
    ├── .env.example          # Backend development template
    ├── .env.production.example # Backend production template
    ├── prisma/
    │   └── schema.prisma     # Persistent SQLite database schema
    ├── tests/
    │   └── core-logic.test.ts  # 55-assertion dependency-free logic suite
    └── src/
        ├── server.ts         # Server bootstrap, CORS, health probes, OpenAPI route
        ├── docs/
        │   └── openapi.ts    # OpenAPI 3.0.3 spec definition
        ├── middleware/       # JWT authenticator and RBAC role guards
        ├── services/         # GPS Simulator, Crowd, Recommendation, Feedback, Personalization, Prediction, Admin, DB
        ├── controllers/      # REST API route controllers
        └── sockets/          # Socket.io live telemetry room gateway
```

---

## 🚀 Quickstart

### Option A: Local Development

1. **Install Dependencies:**
   ```bash
   npm run install:all
   ```
2. **Run Development Servers:**
   ```bash
   npm run dev
   ```
   - **Frontend App:** [http://localhost:5173](http://localhost:5173)
   - **Backend API & Health:** [http://localhost:5000/api/health](http://localhost:5000/api/health)
   - **OpenAPI Documentation:** [http://localhost:5000/api/docs/openapi.json](http://localhost:5000/api/docs/openapi.json)

---

### Option B: Production Container Deployment (Docker Compose)

```bash
# Build and start all services in detached mode
docker compose up -d --build

# View container status & health checks
docker compose ps
```

- **Frontend UI:** [http://localhost:3000](http://localhost:3000)
- **Backend API Gateway:** [http://localhost:5000/api](http://localhost:5000/api)
- **Liveness Probe:** [http://localhost:5000/api/health/live](http://localhost:5000/api/health/live)
- **Readiness Probe:** [http://localhost:5000/api/health/ready](http://localhost:5000/api/health/ready)

---

## 🧪 Testing & Build Verification

```bash
# Core logic tests (55 assertions: crowd, seats, privacy, recommendation, prediction, reviews, incidents, simulator)
npm --prefix server test

# Compile backend / build frontend
npm --prefix server run build
npm --prefix client run build
```

> **Status:** the core-logic suite passes. The Express/Prisma/Socket.io layer and the React client were written without
> package installs available, so they have **not yet been compiled or run**. After `npm run install:all`, run the two
> build commands above first and fix any type errors they report.

---

## 👥 Accounts

| Who | How they sign in |
| :--- | :--- |
| **Everyone (students)** | Create a student account on the Log in tab, or try the demo: `student@jntuk.edu.in` / `Transit@123`. |
| **Owner (admin)** | Only one admin exists: the email and password you put in `server/.env` as `ADMIN_EMAIL` and `ADMIN_PASSWORD` (8+ characters, letters and numbers). It unlocks the Command Center. |

Public sign-up can only ever create students. On start, the old public demo staff accounts are disabled and any other admin rights are removed, so only the owner has control.

## 📬 Questions, complaints and management (owner)

Log in with your owner email and password, then open **Command center**. You will see, in one page:
- **Inbox:** questions and complaints students send from the **Help and complaints** tab. Reply, close or reopen them.
- **Open incidents:** breakdowns and safety reports on buses. Confirm or resolve them.
- **Review moderation queue:** approve or reject student bus ratings.
- **Fleet monitor, routes and stops, bus management, audit log.**

## 🗺️ Routes

R1 and R2 (Bhanugudi ⇄ JNTUK), R3 (Kakinada Port ➔ JNTUK), R4 (Kakinada ➔ **Aditya University**), R5 (Bhanugudi ➔ **Pragati Engineering College** via Aditya), R6 (Aditya ➔ Kakinada), R7 (Pragati ➔ JNTUK). Surampalem stop coordinates are approximate: edit `server/src/data/seed-data.ts` to adjust.

## 🎨 Look and feel

Light and dark mode (toggle in the header, remembered per browser) and a photo header and page background (`client/public/bg.jpg`). Replace that file to change the picture.
