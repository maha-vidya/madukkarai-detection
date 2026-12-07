# ASTROX Cloud Platform Deployment Guide

This guide details the steps to deploy the unified **ASTROX Web Platform & Application Gateway** on cloud virtual private servers (e.g., AWS EC2, DigitalOcean, Hetzner, Linode, Google Cloud) or local ground stations.

---

## 1. System Topology Overview

The complete ASTROX ecosystem consists of 2 coordinated repositories:

```
┌────────────────────────────────────────────────────────┐       ┌──────────────────────────────────────┐
│  REPOSITORY 1: Web Platform & Cloud Orchestration     │       │  REPOSITORY 2: Vision Microservice   │
│  (maha-vidya/Drone-Object-Detection-Website-cloud)     │       │  (maha-vidya/astrox-ai-service-...)  │
├──────────────────────────┬─────────────────────────────┤       ├──────────────────────────────────────┤
│ • React 19 Frontend (:80)│ • Express Gateway (:5000)   │◄─────►│ • FastAPI YOLO Inference (:8000)     │
│ • Static Assets & UI     │ • JWT & MongoDB Persistence │ (VPN) │ • WebRTC/WebSocket Video Feeds       │
│ • deploy/ Orchestration  │ • API Media Proxy           │       │ • Runs on Jetson or GPU Node         │
└──────────────────────────┴─────────────────────────────┘       └──────────────────────────────────────┘
```

---

## 2. Deployment Model A: Containerized (Docker Compose) — Recommended

### Prerequisites
* Linux host (Ubuntu 22.04 LTS / 24.04 LTS recommended)
* Docker Engine (v24.0+) & Docker Compose plugin (`docker compose`)
* Git

### Step-by-Step Instructions

1. **Clone the repository on the server:**
   ```bash
   git clone https://github.com/maha-vidya/Drone-Object-Detection-Website-cloud.git
   cd Drone-Object-Detection-Website-cloud/deploy
   ```

2. **Configure Environment Variables:**
   ```bash
   cp .env.cloud.example .env
   nano .env
   ```
   Fill in your configuration:
   * `PORT=5000`
   * `MONGO_URI`: Your MongoDB Atlas URI or leave default to use local container `mongodb://mongodb:27017/astrox-drone-detection`
   * `JWT_SECRET`: Random 64-character secret
   * `CORS_ORIGINS`: Your server's public domain or IP
   * `AI_SERVICE_URL`: Network address of your Jetson / GPU microservice (e.g. `http://<jetson-ip>:8000`)

3. **Launch the Stack:**
   ```bash
   docker compose up -d --build
   ```

4. **Verify Container Health:**
   ```bash
   docker compose ps
   ```
   * Operator Console UI: `http://<SERVER_IP>:3000`
   * Backend health (through nginx): `http://<SERVER_IP>:3000/api/health`
   * MongoDB and the backend port are **not** exposed publicly (only inside Docker / localhost).

5. **Create the first admin account:**
   ```bash
   docker compose exec backend npm run create-admin
   ```

---

## 3. Deployment Model B: Manual Host Execution (PM2 & Node)

If deploying directly to a VM without Docker:

### 1. Database (MongoDB)
Ensure a MongoDB instance is accessible (either local `mongod` or MongoDB Atlas).

### 2. Backend Application Gateway
```bash
cd Drone-Object-Detection-Website-cloud/backend
npm install --omit=dev
cp ../deploy/.env.cloud.example .env
# Edit .env with your credentials

# Seed initial admin account
npm run create-admin

# Start using PM2 process manager
sudo npm install -g pm2
pm2 start server.js --name "astrox-backend"
```

### 3. Frontend Dashboard Build & Web Server
```bash
cd ../frontend
npm install
VITE_API_BASE_URL=/api NITRO_PRESET=node-server npm run build

# Run the frontend Node server (port 3000)
PORT=3000 pm2 start .output/server/index.mjs --name "astrox-frontend"

# nginx in front: / -> 127.0.0.1:3000, /api -> 127.0.0.1:5000.
# deploy/nginx.conf uses the Docker service names; on a plain VM replace
# "backend:5000" with "127.0.0.1:5000" and "frontend:3000" with "127.0.0.1:3000".
sudo cp ../deploy/nginx.conf /etc/nginx/sites-available/astrox
sudo ln -s /etc/nginx/sites-available/astrox /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

---

## 4. Verification & Diagnostics

Validate system readiness with curl:

```bash
# 1. Check API Gateway status
curl -s -f http://localhost:5000/

# Expected response:
# {"project":"ASTROX Application Gateway","version":"1.0.0","status":"Running"}

# 2. Check Frontend delivery
curl -I http://localhost:3000/
```
