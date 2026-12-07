import express from "express";
import dotenv from "dotenv";
import cors from "cors";

import connectDB from "./config/db.js";

// =======================
// Import Routes
// =======================

import authRoutes from "./routes/auth.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import detectionRoutes from "./routes/detection.routes.js";

// import userRoutes from "./routes/user.routes.js";
// import detectionRoutes from "./routes/detection.routes.js";
// import historyRoutes from "./routes/history.routes.js";
// import healthRoutes from "./routes/health.routes.js";

// =======================
// Load Environment Variables
// =======================

dotenv.config();

// =======================
// Connect Database
// =======================

connectDB();

// =======================
// Create Express App
// =======================

const app = express();

// =======================
// Middleware
// =======================

app.use(cors());

app.use(express.json());

app.use(express.urlencoded({ extended: true }));

app.use("/uploads", express.static("uploads"));

// =======================
// API Routes
// =======================

app.use("/api/auth", authRoutes);

app.use("/api/dashboard", dashboardRoutes);

app.use("/api/detection", detectionRoutes);

// app.use("/api/users", userRoutes);
// app.use("/api/history", historyRoutes);
// app.use("/api/health", healthRoutes);

// =======================
// Home Route
// =======================

app.get("/", (req, res) => {
    res.json({
        project: "ASTROX Guardian Backend",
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
// Start Server
// =======================

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log("--------------------------------");
    console.log("🚀 ASTROX Guardian Backend");
    console.log(`🌐 Server : http://localhost:${PORT}`);
    console.log("--------------------------------");
});