# Madukkarai Animal Threat Watch

Early-warning console for **elephant, tiger, leopard, gaur and wild-boar** sightings around Madukkarai
(railway line and villages). A drone / camera operator types the animals to look for, and **YOLOE**
(open-vocabulary detection) finds them by name, so no custom training is needed to add a new one.

## Pages

| Page | What the operator does there |
|---|---|
| **Dashboard** (`/`) | Active alerts, counts, 7-day map of alerts and cameras, recent alerts, alerts per animal |
| **Detect (image)** (`/detect`) | Type the classes, upload a photo; threat animals boxed by level, alert logged |
| **Live & Video** (`/monitor`) | Scan the **drone's live video** (RTSP from the drone / gimbal camera, or an RTMP push from the drone app), a **webcam / HDMI-USB capture**, or a **recorded video file** every 1–10 s. Sightings list; in a video, click one to jump to that moment |
| **Alerts & Cameras** (`/alerts`) | Tabs: alert log (evidence photo, notification results, acknowledge + note) · cameras (click the map to place) · threat levels, per-animal confidence and alert channels |
| **Settings** (`/settings`) | Login email, password, display name, and live status of server / database / AI service |

Every page shows a **red alarm banner** while alerts are active, with a siren, toast and desktop
notification for new ones. The top bar shows whether the server, database and AI service are up.

Default threat levels: elephant **critical** · tiger, leopard **high** · gaur, wild boar **medium**.

## How detection works

1. YOLOE searches **only the classes the operator types** (default `elephant, tiger, leopard, gaur,
   wild boar`; nothing is added). An empty box uses the standard trained model.
2. A found class raises an alarm only if it is a threat animal ("Counts as" names in the Threat
   levels tab) and clears **that animal's** minimum confidence. Anything else is shown grey, no alarm.
3. A threat → an alert (image kept as evidence) → email / SMS / WhatsApp if configured.
4. Live & Video: while the same animal stays in view at the same camera, frames add **sightings** to
   one alert ("seen 12×") instead of a new alert every few seconds (`LIVE_MERGE_MINUTES`, default 5).

Because YOLOE must pick one of the typed names, an animal you did not type can be given the
closest one: in tests a water buffalo and a wild boar came back as "gaur", a bison as "elephant".
If such animals are common at a site, add them to the box (e.g. `…, water buffalo, cow`) so they
get their own name and no alarm. Measurements: [`ai-service-patch/README.md`](ai-service-patch/README.md).

## Run it locally (Ubuntu)

You need four things running: **MongoDB**, the **AI service**, the **backend** and the **frontend** (plus **MediaMTX** for drone video, see below).

1. **MongoDB** (Docker):
   ```bash
   sudo docker run -d --name mongodb --restart unless-stopped -p 27017:27017 mongo:7
   ```
   If the port is already taken, a MongoDB is already running: check with `sudo docker ps -a`.
2. **AI service**: `astrox-ai-service-object-detection-cloud` with [`ai-service-patch/`](ai-service-patch/README.md)
   applied, running on port 8000.
3. **Backend**:
   ```bash
   cd backend && cp .env.example .env   # set JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD (10+ chars)
   npm install && npm run create-admin && npm run dev
   ```
   Forgot the password? Change `ADMIN_PASSWORD` in `.env`, then `npm run create-admin -- --reset-password`.
4. **Frontend**:
   ```bash
   cd frontend && npm install && npm run dev
   ```
   Open the address it prints and log in. **Settings → System status** shows which part is down.

The backend keeps running when MongoDB is down and answers "Database not connected" instead of
hanging; it reconnects by itself once MongoDB starts.

Tests: `cd backend && npm test` (threat rules against real YOLOE outputs, notification formatting).

## Drone video

```
drone / gimbal camera --RTSP--> MediaMTX --WebRTC--> browser --frame every N s--> backend --> YOLOE
drone app (DJI etc.) --RTMP push--/
```

1. Start MediaMTX (from the project folder):
   ```bash
   sudo docker run -d --name mediamtx --restart unless-stopped \
     -v "$PWD/deploy/mediamtx.yml:/mediamtx.yml:ro" \
     -p 127.0.0.1:9997:9997 -p 127.0.0.1:8889:8889 -p 8189:8189/udp -p 1935:1935 -p 8554:8554 \
     bluenviron/mediamtx:1
   ```
2. Put the computer on the drone's network (controller Wi-Fi / Ethernet).
3. **Live & Video → Drone**:
   - *Drone camera (RTSP)*: enter the camera's RTSP address (from its manual, e.g.
     `rtsp://192.168.144.25:8554/main.264`), Save, Connect.
   - *Pushed stream (RTMP)*: in the drone app's RTMP live-stream setting enter
     `rtmp://<this-computer-LAN-IP>:1935/push`, start streaming, Connect.
4. Pick the camera/location (for the map pin), press **Start scanning**.

The top-bar status and error messages say which part is missing (MediaMTX not running, no video
from the drone, nothing pushed yet). Viewing from another computer: add this computer's LAN IP to
`webrtcAdditionalHosts` in `deploy/mediamtx.yml`. Docker Compose (`deploy/`) includes MediaMTX.

## Configuration (`backend/.env`)

| Variable | Meaning |
|---|---|
| `MONGO_URI`, `JWT_SECRET`, `PORT` | Database, login token secret, API port (5000) |
| `AI_SERVICE_URL` | YOLOE service (default `http://127.0.0.1:8000`) |
| `CORS_ORIGINS` | Allowed frontend origins (empty = any, fine for local use) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First login, created by `npm run create-admin` |
| `ALERT_NOTIFY_MIN_LEVEL` | Lowest level that sends email/SMS/WhatsApp (default `high`) |
| `ALERT_COOLDOWN_MINUTES` | No repeat notification for the same animal and camera (default 10) |
| `LIVE_MERGE_MINUTES` | Live/video: repeat sightings join the open alert (default 5, `0` = off) |
| `SMTP_*`, `ALERT_EMAIL_TO` | Email alerts |
| `TWILIO_*`, `ALERT_SMS_TO`, `ALERT_WHATSAPP_TO` | SMS and WhatsApp alerts (Twilio) |
| `INGEST_SECRET` | Key for `POST /api/threat/ingest` (cameras pushing detections directly) |
| `MEDIAMTX_API_URL`, `MEDIAMTX_WHEP_URL` | MediaMTX control API and WebRTC (defaults `http://127.0.0.1:9997`, `:8889`) |

## API

| Endpoint | Purpose |
|---|---|
| `POST /api/auth/login` · `GET/PUT /api/auth/profile` · `PUT /api/auth/change-password` | Account |
| `POST /api/threat/detect` | Image (multipart `file`, `classes`, `cameraId`, `mode=live`) → detections + alert |
| `POST /api/threat/ingest` | Header `X-Ingest-Key`; JSON `{ cameraId, detections: [{class, confidence, bbox}], imageBase64? }` |
| `GET/PUT /api/threat/config` | Threat animals, levels, confidence (PUT: admin) |
| `GET /api/alerts` · `/stats` · `/:id/image` · `PATCH /:id/acknowledge` · `POST /acknowledge-all` | Alert log |
| `GET/POST/PUT/DELETE /api/cameras` | Camera positions (changes: admin) |
| `GET /api/stream/feeds` · `PUT /api/stream/drone` · `POST /api/stream/whep/:feed` | Drone feeds: status, camera address (admin), WebRTC handshake (SDP) |
| `GET /api/health` | Server, database and AI service status |

## Cloud deployment

See [`deploy/CLOUD_DEPLOYMENT.md`](deploy/CLOUD_DEPLOYMENT.md) (`docker compose up -d --build`).
The live camera needs HTTPS (or localhost) because browsers only allow camera access there.
