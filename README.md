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
    │   ├── phase11-integration.test.ts # 49-assertion security & regression test suite
    │   └── phase12-production.test.ts  # 49-assertion production readiness test suite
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

## 🧪 Automated Testing & Build Verification

Run the full automated verification suite:

```bash
# 1. Run Phase 11 Security & Regression Suite (49/49 passing)
npx tsx server/tests/phase11-integration.test.ts

# 2. Run Phase 12 Production Readiness Suite (49/49 passing)
npx tsx server/tests/phase12-production.test.ts

# 3. Run Phase 13 Release Smoke Test Suite
npx tsx server/tests/phase13-smoketest.ts

# 4. Compile Backend TypeScript
npm --prefix server run build

# 5. Compile Frontend Production Bundle
npm --prefix client run build
```

---

## 👥 Seeded Demonstration Accounts (Password: `Transit@123`)

| Role | Email | Persona & Access |
| :--- | :--- | :--- |
| **`STUDENT`** | `student@jntuk.edu.in` | JNTU Kakinada student commuter (commute radar, recommendations, reviews, alarms). |
| **`DRIVER`** | `driver@aprtc-demo.in` | AP transit bus driver (live crowd and seat overrides on assigned bus `AP-05-TX-1011`). |
| **`CONDUCTOR`** | `conductor@aprtc-demo.in` | AP transit bus conductor (seat availability and delay reports). |
| **`TRANSIT_AUTHORITY`** | `authority@aptransit.gov.in` | Kakinada Transit Operations Officer (incident triage, review moderation, fleet monitor). |
| **`ADMIN`** | `admin@aptransit.gov.in` | System Administrator (full fleet/route CRUD, stop reordering, audit trail). |
