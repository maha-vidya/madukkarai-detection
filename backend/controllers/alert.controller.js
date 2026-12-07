import fs from "fs";
import path from "path";
import mongoose from "mongoose";

import Alert from "../models/Alert.js";
import { THREAT_LEVELS } from "../config/threats.js";
import { ALERT_IMAGE_DIR } from "./threat.controller.js";

export const alertToJSON = (a) => ({
    id: a._id,
    level: a.level,
    primaryThreat: a.primaryThreat,
    primaryLabel: a.primaryLabel,
    counts: a.counts instanceof Map ? Object.fromEntries(a.counts) : a.counts ?? {},
    detections: a.detections,
    source: a.source,
    cameraId: a.camera,
    cameraName: a.cameraName,
    missionId: a.mission ?? null,
    location: a.location?.lat != null ? a.location : null,
    hasImage: Boolean(a.imageFile),
    imageWidth: a.imageWidth,
    imageHeight: a.imageHeight,
    status: a.status,
    acknowledgedBy: a.acknowledgedBy,
    acknowledgedAt: a.acknowledgedAt,
    note: a.note,
    notifications: a.notifications,
    sightings: a.sightings ?? 1,
    lastSeenAt: a.lastSeenAt ?? a.createdAt,
    createdAt: a.createdAt
});

// GET /api/alerts?status=&level=&camera=&threat=&since=&limit=
export const listAlerts = async (req, res) => {
    const q = {};
    const { status, level, camera, threat, since } = req.query;

    if (["active", "acknowledged"].includes(status)) q.status = status;
    if (THREAT_LEVELS.includes(level)) q.level = level;
    if (camera && mongoose.isValidObjectId(camera)) q.camera = camera;
    if (typeof threat === "string" && threat) q.primaryThreat = threat;
    if (since && !Number.isNaN(Date.parse(since))) q.createdAt = { $gt: new Date(since) };

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
    const alerts = await Alert.find(q).sort({ createdAt: -1 }).limit(limit).lean();
    res.json({ success: true, alerts: alerts.map(alertToJSON) });
};

// GET /api/alerts/stats
export const alertStats = async (req, res) => {
    const day = new Date(Date.now() - 24 * 3600 * 1000);
    const week = new Date(Date.now() - 7 * 24 * 3600 * 1000);

    const [active, today, total, byAnimal, byLevel, perDay] = await Promise.all([
        Alert.countDocuments({ status: "active" }),
        Alert.countDocuments({ createdAt: { $gte: day } }),
        Alert.countDocuments({}),
        Alert.aggregate([{ $match: { createdAt: { $gte: week } } }, { $group: { _id: "$primaryThreat", count: { $sum: 1 } } }]),
        Alert.aggregate([{ $match: { status: "active" } }, { $group: { _id: "$level", count: { $sum: 1 } } }]),
        Alert.aggregate([
            { $match: { createdAt: { $gte: week } } },
            { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Kolkata" } }, count: { $sum: 1 } } },
            { $sort: { _id: 1 } }
        ])
    ]);

    res.json({
        success: true,
        active,
        today,
        total,
        activeByLevel: Object.fromEntries(byLevel.map((r) => [r._id, r.count])),
        last7DaysByAnimal: Object.fromEntries(byAnimal.map((r) => [r._id, r.count])),
        last7DaysPerDay: perDay.map((r) => ({ date: r._id, count: r.count }))
    });
};

const findAlert = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        res.status(404).json({ success: false, message: "Alert not found." });
        return null;
    }
    const alert = await Alert.findById(req.params.id);
    if (!alert) res.status(404).json({ success: false, message: "Alert not found." });
    return alert;
};

// GET /api/alerts/:id
export const getAlert = async (req, res) => {
    const alert = await findAlert(req, res);
    if (alert) res.json({ success: true, alert: alertToJSON(alert) });
};

// PATCH /api/alerts/:id/acknowledge   { note? }
export const acknowledgeAlert = async (req, res) => {
    const alert = await findAlert(req, res);
    if (!alert) return;
    if (alert.status !== "acknowledged") {
        alert.status = "acknowledged";
        alert.acknowledgedBy = req.user?.email ?? "";
        alert.acknowledgedAt = new Date();
    }
    if (typeof req.body?.note === "string") alert.note = req.body.note.slice(0, 1000);
    await alert.save();
    res.json({ success: true, alert: alertToJSON(alert) });
};

// POST /api/alerts/acknowledge-all
export const acknowledgeAll = async (req, res) => {
    const r = await Alert.updateMany(
        { status: "active" },
        { status: "acknowledged", acknowledgedBy: req.user?.email ?? "", acknowledgedAt: new Date() }
    );
    res.json({ success: true, acknowledged: r.modifiedCount });
};

// GET /api/alerts/:id/image   (authenticated; evidence photo)
export const alertImage = async (req, res) => {
    const alert = await findAlert(req, res);
    if (!alert) return;
    const file = path.basename(alert.imageFile || "");
    const full = path.join(ALERT_IMAGE_DIR, file);
    if (!file || !fs.existsSync(full)) {
        return res.status(404).json({ success: false, message: "No image for this alert." });
    }
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.sendFile(full);
};
