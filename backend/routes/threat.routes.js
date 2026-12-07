import express from "express";
import multer from "multer";
import crypto from "crypto";

import authMiddleware from "../middleware/auth.middleware.js";
import requireRole from "../middleware/role.middleware.js";
import {
    detectThreat,
    getThreatConfig,
    ingestDetections,
    updateDefaultSearch,
    updateThreatConfig
} from "../controllers/threat.controller.js";

const router = express.Router();

const upload = multer({
    dest: "uploads/",
    limits: { fileSize: 25 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith("image/")) return cb(null, true);
        cb(new Error("Only image files are allowed."));
    }
});

// Shared-secret check for machine-to-machine ingest (live cameras / AI service).
const ingestAuth = (req, res, next) => {
    const secret = process.env.INGEST_SECRET || "";
    const given = String(req.get("x-ingest-key") || "");
    const ok = secret.length >= 16 && given.length === secret.length &&
        crypto.timingSafeEqual(Buffer.from(given), Buffer.from(secret));
    if (!ok) return res.status(401).json({ success: false, message: "Invalid ingest key." });
    next();
};

router.post("/detect", authMiddleware, upload.single("file"), detectThreat);
router.post("/ingest", ingestAuth, express.json({ limit: "10mb" }), ingestDetections);
router.get("/config", authMiddleware, getThreatConfig);
router.put("/config", authMiddleware, requireRole("admin"), updateThreatConfig);
router.put("/default-search", authMiddleware, requireRole("admin"), updateDefaultSearch);

export default router;
