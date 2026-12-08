# Madukkarai Animal Threat Watch

Early-warning console for **elephant, tiger, leopard, gaur and wild-boar** sightings around Madukkarai
(railway line and villages). **YOLOE** (open-vocabulary detection) looks for exactly the animals
switched on in **Alert Rules** (these five by default). Nobody types classes on the scan pages:
the rules decide what is detected.

## Pages

Look and layout follow the ASTROX console (logo, sidebar, top bar with **Ctrl+K search** over pages,
missions and alerts, a **bell** with the active alerts, and a system-status menu). Everything shown
comes from the real database: a **mission** is one drone / webcam / video scan from *Start mission*
to *End mission*, or one image check.

| Page | What the operator does there |
|------|------------------------------|
| **Dashboard** (`/`) | Drone feed state, 30-day missions / objects / alerts / sightings, system status (backend, database, AI, video server), mission activity chart, latest alerts, threat map, last 5 missions |
| **Live Drone / Webcam** (`/webcam`) | Connect the **drone's live video** (RTSP from the drone / gimbal camera, or an RTMP push from the drone app) or a **webcam / HDMI-USB capture**, then **Start mission**: a frame is scanned every 1–10 s. Detection Result panel, settings panel, and a table of every object found (search, filter, sort, CSV) |
| **Image Detection** (`/image-detection`) | Upload a photo; threat animals boxed by level, alert logged, saved as an image mission |
| **Video Detection** (`/video-detection`) | Load a recorded drone video and press Start mission (it starts playing). A progress bar shows how much has been scanned. At the end you get **"Video analysis complete"**; if the mission is ended early, the video is changed, the page is left or parts are skipped by seeking, you get **"Video analysis NOT completed"** (and a confirm before ending early). Click a row to jump to that moment |
| **Mission Report** (`/history`, `/history/:id`) | Every mission with filters (source, time, alerts only, text) and CSV export. A mission's page: frames, detections, alerts, highest level, what was searched and found, **Complete / Incomplete** for video missions (with how much was scanned), and each sighting with its evidence photo (acknowledge, CSV, print / PDF, delete for admins) |
| **Alert Rules** (`/alerts`) | Tabs: rules · alert log · cameras. **Rules are live**: add a rule (animal, search names, *count ≥ N*, level, min. confidence — with a preview sentence like "Alerts HIGH when 2 or more Elephant are seen at ≥ 40%"), switch a rule on/off, edit or delete it; each change is saved at once and applies to the next frame scanned. Switched-off animals are not searched for at all. Also shows the server's notification channels · alert log (evidence photo, notification results, acknowledge + note) · cameras (click the map to place) |
| **Analytics** (`/analytics`) | Filter by source and Today / 7 / 30 days / All: alerts per day by level, alerts by animal, hour of day and camera, objects found; CSV |
| **Profile** (`/profile`) | Name, login email, password, session |
| **Settings** (`/settings`) | Drone camera RTSP address and feed status, siren and desktop notifications, light / dark display. (Rules are on Alert Rules, system status in the top bar and dashboard, scan interval on the scan pages, where the last choice is remembered.) |

## How detection works

1. YOLOE searches **only the switched-on rules** (default `elephant, tiger, leopard, gaur, wild boar`):
   the first search name of each. Anything a client sends is ignored. At least one rule must stay on,
   at most 20.
2. A find raises an alarm when it clears **that animal's** minimum confidence **and** at least
   *count* of that animal are in the frame (count ≥ 1 by default); otherwise it is shown grey with
   no alarm.
3. A threat → an alert (image kept as evidence) → email / SMS / WhatsApp if configured.
4. Live / video missions: while the same animal stays in view at the same camera, frames add **sightings** to
   one alert of that mission ("seen 12×") instead of a new alert every few seconds (`LIVE_MERGE_MINUTES`, default 5).

Because YOLOE must pick one of the five names, another animal can be given the closest one: in
tests a water buffalo came back as "gaur" and a bison as "elephant" (horses as a low-confidence
"gaur", below the alarm floor). The per-animal minimum confidence in Alert Rules keeps most of these
from raising an alarm. Measurements: [`ai-service-patch/README.md`](ai-service-patch/README.md).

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
   Open the address it prints and log in. The **system-status menu in the top bar** shows which part is down.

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
3. *Drone camera (RTSP)*: in **Settings → Connected drone** enter the camera's RTSP address (from
   its manual, e.g. `rtsp://192.168.144.25:8554/main.264`) and Save.
   *Pushed stream (RTMP)*: in the drone app's RTMP live-stream setting enter
   `rtmp://<this-computer-LAN-IP>:1935/push` and start streaming.
4. **Live Drone / Webcam → Drone**: pick the feed, **Connect drone**, pick the camera/location (for
   the map pin), press **Start mission**. **End mission** when the patrol is over; the report is in
   **Mission Report**.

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
| `POST /api/threat/detect` | Image (multipart `file`, `cameraId`, `mode=live`, `missionId`; no class list, the switched-on rules are searched) → detections + alert. Without `missionId` an image check is saved as its own mission |
| `POST /api/threat/ingest` | Header `X-Ingest-Key`; JSON `{ cameraId, detections: [{class, confidence, bbox}], imageBase64? }` |
| `GET/PUT /api/threat/config` | Alert rules (`label`, `prompts`, `level`, `minConfidence`, `minCount`, `enabled`) and the resulting search list (PUT: admin) |
| `GET/POST /api/missions` · `GET /:id` · `POST /:id/end` · `DELETE /:id` | Missions: list (`source`, `range`, `q`, `threats=1`, `page`), start, report with its alerts, end (video files send `mediaDuration`, `coveredSeconds`, `skippedSeconds`; the mission is saved as complete or not), delete (admin) |
| `GET /api/analytics?range=today\|7d\|30d\|all&source=` | Totals and per-day / animal / level / hour / camera / object counts |
| `GET /api/alerts` · `/stats` · `/:id/image` · `PATCH /:id/acknowledge` · `POST /acknowledge-all` | Alert log |
| `GET/POST/PUT/DELETE /api/cameras` | Camera positions (changes: admin) |
| `GET /api/stream/feeds` · `PUT /api/stream/drone` · `POST /api/stream/whep/:feed` | Drone feeds: status, camera address (admin), WebRTC handshake (SDP) |
| `GET /api/health` | Server, database and AI service status |

## Cloud deployment

See [`deploy/CLOUD_DEPLOYMENT.md`](deploy/CLOUD_DEPLOYMENT.md) (`docker compose up -d --build`).
The live camera needs HTTPS (or localhost) because browsers only allow camera access there.
