import express from "express";
import axios from "axios";
import mongoose from "mongoose";

import { aiServiceUrl } from "../services/yolo.service.js";

const router = express.Router();

// Public: no secrets, just whether each part of the system is reachable.
router.get("/", async (req, res) => {
    let ai = { status: "offline" };
    try {
        const { data } = await axios.get(`${aiServiceUrl()}/health`, { timeout: 3000 });
        ai = { status: "online", model: data?.model, yoloe: data?.yoloe?.enabled ?? false };
    } catch {
        /* AI service unreachable */
    }

    res.json({
        success: true,
        status: "healthy",
        database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
        model: ai.status === "online" ? "YOLOE" : "AI service offline",
        device: ai.status === "online" ? "AI service online" : "AI service offline",
        ai
    });
});

export default router;
