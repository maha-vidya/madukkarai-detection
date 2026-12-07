import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import mongoose from "mongoose";

import connectDB from "./config/db.js";

// =======================
// Import Routes
// =======================

import authRoutes from "./routes/auth.routes.js";
import threatRoutes from "./routes/threat.routes.js";
import alertRoutes from "./routes/alert.routes.js";
import cameraRoutes from "./routes/camera.routes.js";
import healthRoutes from "./routes/health.routes.js";
import streamRoutes from "./routes/stream.routes.js";
import { missionRouter, analyticsRouter } from "./routes/mission.routes.js";
import { ensureDronePath } from "./services/stream.service.js";

// =======================
// Load Environment Variables
// =======================

dotenv.config();

// =======================
// Connect Database
// =======================

connectDB();

// Give MediaMTX the saved drone camera address (best effort; also re-checked on use).
mongoose.connection.on("connected", () => {
    ensureDronePath().catch(() => {});
});

// =======================
// Create Express App
// =======================

const app = express();

// =======================
// Middleware
// =======================

// CORS_ORIGINS: comma-separated list of allowed frontend origins.
// Unset (local development) = allow any origin.
const corsOrigins = (process.env.CORS_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
app.use(cors(corsOrigins.length ? { origin: corsOrigins } : undefined));

app.use(express.json());

app.use(express.urlencoded({ extended: true }));


// =======================
// API Routes
// =======================

// Without a database nothing can be saved: say so clearly instead of hanging.
app.use("/api", (req, res, next) => {
    if (req.path.startsWith("/health") || mongoose.connection.readyState === 1) return next();
    res.status(503).json({
        success: false,
        message: "Database not connected. Start MongoDB (see README), the backend reconnects by itself."
    });
});

app.use("/api/auth", authRoutes);

app.use("/api/threat", threatRoutes);

app.use("/api/alerts", alertRoutes);

app.use("/api/cameras", cameraRoutes);

app.use("/api/health", healthRoutes);

app.use("/api/stream", streamRoutes);

app.use("/api/missions", missionRouter);

app.use("/api/analytics", analyticsRouter);

// =======================
// Home Route
// =======================

app.get("/", (req, res) => {
    res.json({
        project: "Madukkarai Animal Threat Watch - Backend",
        version: "1.0.0",
        status: "Running"
    });
});

// =======================
// 404 Route
// =======================

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Route Not Found"
    });
});

// =======================
// Error Handler (e.g. rejected / oversized uploads)
// =======================

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    const status = err.name === "MulterError" || err.message === "Only image files are allowed." ? 400 : 500;
    if (status === 500) console.error(err);
    res.status(status).json({
        success: false,
        message: status === 400 ? err.message : "Internal server error"
    });
});

// =======================
// Start Server
// =======================

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log("--------------------------------");
    console.log("🐘 Madukkarai Animal Threat Watch - Backend");
    console.log(`🌐 Server : http://localhost:${PORT}`);
    console.log("--------------------------------");
});