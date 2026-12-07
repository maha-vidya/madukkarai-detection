# Madukkarai Animal Threat Watch

Early-warning console for **elephant, tiger, leopard, gaur and wild-boar** sightings around Madukkarai
(railway line and villages), built on the ASTROX platform. Detection uses **YOLOE** open-vocabulary
models, so animals are found by name: no custom training is needed to add a new one.

## What it does

| Page | Purpose |
|---|---|
| **Dashboard** | Active alerts, 24 h / all-time counts, 7-day map, alerts per animal |
| **Detect** | Type the classes to look for, upload a camera / drone image; threat animals boxed by level, alert created automatically |
| **Alerts & Cameras** | Tabs: alert log (evidence photo, notification results, acknowledge + note) · camera positions (click the map) · threat levels, per-animal confidence and alert channels |
| **Threat Map** | Cameras and alerts on OpenStreetMap; active alerts pulse |
| **History & Saved** | Past runs and saved results |

Every page shows a **red alarm banner** while alerts are active, with a siren (Web Audio), toast and
desktop notification for new ones.

Default threat levels: elephant **critical** · tiger, leopard **high** · gaur, wild boar **medium**.

### How detection works

1. YOLOE searches **only the classes the operator types** (default `elephant, tiger, leopard, gaur,
   wild boar`; nothing is added). An empty box uses the standard trained model.
2. A found class raises an alarm only if it is a threat animal ("Counts as" names in the threat
   levels tab) and clears **that animal's** minimum confidence. Anything else is shown grey, no alarm.
3. Any threat → an alert (with the image kept as evidence) → notifications.

Because YOLOE must pick one of the typed names, an animal you did not type can be given the
closest one: in tests a water buffalo and a wild boar came back as "gaur", a bison as "elephant".
If such animals are common at a site, add them to the box (e.g. `…, water buffalo, cow`) so they
get their own name and no alarm.

Results on sample photos and tuning notes: [`ai-service-patch/README.md`](ai-service-patch/README.md).

### Alert notifications (all optional, set in `backend/.env`)

| Channel | Settings |
|---|---|
| Email | `SMTP_*`, `ALERT_EMAIL_TO` |
| SMS (Twilio) | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_SMS_FROM`, `ALERT_SMS_TO` |
| WhatsApp (Twilio) | same SID/token, `TWILIO_WHATSAPP_FROM`, `ALERT_WHATSAPP_TO` |

`ALERT_NOTIFY_MIN_LEVEL` (default `high`) and `ALERT_COOLDOWN_MINUTES` (default 10, per animal and
camera) stop alert floods. Every alert is still logged and shown on the dashboard.

### Live cameras

Cameras or the AI service can push detections to `POST /api/threat/ingest` with header
`X-Ingest-Key: $INGEST_SECRET` and JSON `{ cameraId, detections: [{class, confidence, bbox}], imageBase64? }`.
The same threat rules and notifications apply.

### Setup in short

1. AI service: apply [`ai-service-patch/`](ai-service-patch/README.md) to `astrox-ai-service-object-detection-cloud`.
2. Backend: `cd backend && cp .env.example .env` (fill it in) `&& npm install && npm run create-admin && npm start`.
3. Frontend: `cd frontend && npm install && npm run dev`.
4. Cloud: see [`deploy/CLOUD_DEPLOYMENT.md`](deploy/CLOUD_DEPLOYMENT.md) (`docker compose up -d --build`).

Tests: `cd backend && npm test` (threat rules against real YOLOE outputs, notification formatting).

---

# ASTROX Web Platform & Cloud Orchestration

The **ASTROX Web Platform** constitutes the central operator command-and-control dashboard, application gateway, and cloud orchestration hub for the ASTROX aerial intelligence system.

This repository integrates:
* **`frontend/`**: Modern React-based operator dashboard for live aerial surveillance and telemetry tracking.
* **`backend/`**: Central Node.js / Express API gateway handling authentication, database persistence, and vision proxying.
* **`deploy/`**: Complete cloud orchestration hub with Docker Compose definitions, Nginx reverse proxy configs, `.env` templates, and Cloud VPS runbooks.

---

## 1. System Ecosystem (2-Repository Architecture)

The complete ASTROX platform is organized into two decoupled repositories:

| Repository | Primary Stack | Architecture Role | Description |
| :--- | :--- | :--- | :--- |
| [**Drone-Object-Detection-Website-cloud**](https://github.com/maha-vidya/Drone-Object-Detection-Website-cloud.git) | React 19, Node.js, Express, MongoDB, Docker | Application & Cloud Gateway *(This Repo)* | Central operator console, authentication, mission logs, and cloud deployment orchestration. |
| [**astrox-ai-service-object-detection-cloud**](https://github.com/maha-vidya/astrox-ai-service-object-detection-cloud.git) | Python 3.10, FastAPI, YOLO, ByteTrack, WebRTC | Perception & Inference Microservice | Hardware-accelerated vision engine running YOLO detection, multi-target tracking, and low-latency streaming on Jetson / GPU. |

```mermaid
flowchart LR
    subgraph ClientLayer["Operator Layer"]
        UI["Operator Console\n(React 19 / Vite)\n:3000 / :80"]
    end

    subgraph AppLayer["Web Platform & Cloud (This Repo)"]
        GW["Express Gateway\n:5000"]
        AUTH["JWT Auth Engine"]
        DEPLOY["deploy/\n(Docker Compose & Nginx)"]
        GW <--> AUTH
    end

    subgraph ExternalServices["External Infrastructure"]
        DB[("MongoDB Database\n:27017")]
        AI["Vision Microservice\n(FastAPI / YOLO)\n:8000"]
    end

    UI <-->|REST Requests & Auth| GW
    GW <-->|User Records & Mission Logs| DB
    GW -->|Media Ingestion & Detection Proxy| AI
    AI -.->|WebRTC Live Video & WebSocket Telemetry| UI
```

---

## 2. Repository Layout

```
Drone-Object-Detection-Website-cloud/
├── frontend/             # Operator Command Console
│   ├── src/              # React 19, TypeScript, TanStack Router, Tailwind CSS
│   ├── package.json      # Frontend UI dependencies
│   └── vite.config.ts    # Vite bundler configuration
│
├── backend/              # Central Application Gateway
│   ├── controllers/      # Auth, user, dashboard, and detection controllers
│   ├── models/           # Mongoose schemas (User, Mission, Detection)
│   ├── routes/           # RESTful API endpoints
│   ├── server.js         # Express 5 entrypoint
│   └── package.json      # Gateway dependencies
│
├── deploy/               # Cloud Orchestration & Production Hub
│   ├── .env.cloud.example # Production environment configuration template
│   ├── docker-compose.yml # Multi-container orchestration (Web, Gateway, DB)
│   ├── nginx.conf        # Production reverse proxy routing configuration
│   ├── Dockerfile.backend # Backend container build definition
│   ├── Dockerfile.frontend# Frontend container build definition
│   └── CLOUD_DEPLOYMENT.md# Complete Cloud VPS deployment runbook
│
├── .env.cloud.example    # Root copy of environment configuration template
└── README.md             # Platform architecture & operational guide
```

---

## 3. Operator Console Module Map (Frontend Routes)

The operator console utilizes TanStack file-based routing with full type safety:

| Route | Capability | Operational Purpose |
| :--- | :--- | :--- |
| `/` | Tactical Mission Overview | Real-time mission summary, quick statistics, and system readiness. |
| `/webcam` | Local & RTSP Feed Manager | Sensor selection, camera discovery, and RTSP datalink controls. |
| `/image-detection` | Detect | Type the classes to search, upload an image; threat animals raise an alert. |
| `/alerts` | Alerts & Cameras | Tabs: alert log · cameras (`?tab=cameras`) · threat levels & notifications (`?tab=threats`). |
| `/threat-map` | Threat Map | Cameras and alerts on the map. |
| `/video-detection` | Video Mission Diagnostics | Batch video processing with detection statistics and downloadable outputs. |
| `/history` | History & Saved | Past detection runs, with a Saved tab. |
| `/analytics` | Surveillance Metrics | Target classification distribution and detection frequency charts. |
| `/profile` | Operator Profile Management | Operator credentials, permissions, and session details. |
| `/settings` | System & UI Preferences | Video streaming latency settings, theme, and network targets. |
| `/login` | Authentication Portal | Secure operator login with JWT token acquisition. |

---

## 4. Cloud Deployment (Production)

The quickest way to deploy the web platform in production on any Linux cloud VPS (AWS, DigitalOcean, Hetzner, GCP):

```bash
# 1. Navigate to deployment hub
cd deploy

# 2. Configure environment parameters
cp .env.cloud.example .env
# Edit .env with your production credentials, Mongo URI, and JWT Secret

# 3. Launch with Docker Compose
docker compose up -d --build
```

* **Operator Console UI:** `http://<SERVER_IP>:3000` (or Port 80 via Nginx)
* **Application Gateway:** `http://<SERVER_IP>:5000/`

For detailed manual instructions, PM2 service setup, SSL certificates, and Nginx configurations, see [**`deploy/CLOUD_DEPLOYMENT.md`**](deploy/CLOUD_DEPLOYMENT.md).

---

## 5. Local Development Setup

### Prerequisites
* **Node.js** (v18.0.0 or higher)
* **npm** (v9.0.0 or higher)
* **MongoDB** (Local instance on `localhost:27017` or a MongoDB Atlas cloud URI)

### Step 1: Start Application Gateway (`backend/`)
```bash
cd backend
npm install
cp ../deploy/.env.cloud.example .env # Or configure local variables
npm run dev
```
*Verification:* `curl http://localhost:5000/` returns `{"status":"Running"}`.

### Step 2: Start Operator Console (`frontend/`)
```bash
cd ../frontend
npm install
npm run dev
```
*Access UI at:* `http://localhost:5173` (or `http://localhost:3000`)

---

## 6. API Reference Specification

### Authentication Endpoints (`/api/auth`)
* `POST /api/auth/login` — Authenticate operator credentials; returns signed JWT bearer token.
* `GET /api/auth/profile` — Retrieve authenticated user profile metadata *(Protected)*.
* `PUT /api/auth/profile` — Update user metadata and preferences *(Protected)*.
* `PUT /api/auth/change-password` — Rotate existing authentication credentials *(Protected)*.

### Dashboard & Telemetry Endpoints (`/api/dashboard`)
* `GET /api/dashboard/stats` — Retrieve aggregated flight metrics, active targets, and fleet readiness.

### Vision Relay Endpoints (`/api/detection`)
* `POST /api/detection/image` — Ingest single-frame media; validates payload and proxies request to the Vision Microservice.

---

## 7. Environment Configuration Parameters

| Variable | Scope | Type | Description |
| :--- | :--- | :--- | :--- |
| `PORT` | Gateway | Integer | Listening port for Express application (default: `5000`). |
| `NODE_ENV` | Gateway | String | Operational mode (`development`, `production`). |
| `MONGO_URI` | Gateway | String | Fully qualified MongoDB connection string. |
| `JWT_SECRET` | Gateway | String | Cryptographic key utilized for HMAC-SHA256 JWT tokens. |
| `AI_SERVICE_URL` | Gateway | String | Network address of the Vision Microservice (`astrox-ai-service`). |
| `CORS_ORIGINS` | Gateway | String | Allowed client origins for Cross-Origin Resource Sharing. |

---

## 8. Quality Assurance & System Verification

Run baseline probes to confirm system readiness:

```bash
# Verify Gateway Health
curl -s http://localhost:5000/ | grep -q "Running" && echo "Gateway: ONLINE" || echo "Gateway: OFFLINE"

# Test Authentication Ingestion
curl -X POST http://localhost:5000/api/auth/login \
     -H "Content-Type: application/json" \
     -d '{"email":"operator@astrox.co.in","password":"invalid_test"}'
```
# madukkarai-detection
