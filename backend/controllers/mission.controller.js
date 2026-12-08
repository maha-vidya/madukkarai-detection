import mongoose from "mongoose";

import Mission from "../models/Mission.js";
import Alert from "../models/Alert.js";
import Camera from "../models/Camera.js";
import { THREAT_LEVELS, levelRank } from "../config/threats.js";
import { getConfig, searchClasses } from "../services/threat.service.js";
import { alertToJSON } from "./alert.controller.js";

export const MISSION_SOURCES = ["drone", "webcam", "video", "image"];

export const missionToJSON = (m) => ({
    id: m._id,
    name: m.name,
    source: m.source,
    status: m.status,
    classes: m.classes ?? [],
    cameraId: m.camera,
    cameraName: m.cameraName,
    mediaName: m.mediaName,
    startedAt: m.startedAt,
    endedAt: m.endedAt ?? null,
    lastFrameAt: m.lastFrameAt ?? null,
    mediaDuration: m.mediaDuration ?? null,
    coveredSeconds: m.coveredSeconds ?? null,
    skippedSeconds: m.skippedSeconds ?? null,
    completed: m.completed ?? null,
    framesScanned: m.framesScanned ?? 0,
    threatFrames: m.threatFrames ?? 0,
    detections: m.detections ?? 0,
    objects: m.objects instanceof Map ? Object.fromEntries(m.objects) : m.objects ?? {},
    alertCount: m.alertCount ?? 0,
    topLevel: m.topLevel || null,
    createdBy: m.createdBy
});

const defaultName = (source, cameraName, mediaName) => {
    const when = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
    const what = { drone: "Drone patrol", webcam: "Webcam watch", video: "Video scan", image: "Image check" }[source];
    const where = mediaName || cameraName;
    return `${what}${where ? ` · ${where}` : ""} · ${when}`.slice(0, 120);
};

/** Create a mission (used by POST /api/missions and by single image checks). */
export const startMission = async ({ source, name, cameraId, mediaName, user, ended = false }) => {
    let camera = null;
    if (cameraId && mongoose.isValidObjectId(cameraId)) camera = await Camera.findById(cameraId).lean();
    const cleanName = typeof name === "string" ? name.trim().slice(0, 120) : "";
    const media = typeof mediaName === "string" ? mediaName.trim().slice(0, 200) : "";
    return Mission.create({
        name: cleanName || defaultName(source, camera?.name, media),
        source,
        classes: searchClasses(await getConfig()),
        camera: camera?._id ?? null,
        cameraName: camera?.name ?? "",
        mediaName: media,
        status: ended ? "ended" : "active",
        endedAt: ended ? new Date() : undefined,
        createdBy: user?.email ?? ""
    });
};

/**
 * Count one scanned frame on a mission: frames, boxes, most of each class in
 * one frame, and the alert it raised or added a sighting to.
 */
export const recordFrame = async (mission, { detections, summary, newAlert }) => {
    const inc = { framesScanned: 1, detections: detections.length };
    if (summary) inc.threatFrames = 1;
    if (newAlert) inc.alertCount = 1;

    const perClass = {};
    for (const d of detections) perClass[d.className] = (perClass[d.className] ?? 0) + 1;
    const max = {};
    for (const [k, n] of Object.entries(perClass)) max[`objects.${k.replace(/[.$]/g, "_")}`] = n;

    const set = { lastFrameAt: new Date() };
    if (summary && levelRank(summary.level) > levelRank(mission.topLevel || "")) set.topLevel = summary.level;

    await Mission.updateOne({ _id: mission._id }, { $inc: inc, $max: max, $set: set });
};

const findMission = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        res.status(404).json({ success: false, message: "Mission not found." });
        return null;
    }
    const m = await Mission.findById(req.params.id);
    if (!m) res.status(404).json({ success: false, message: "Mission not found." });
    return m;
};

// POST /api/missions   { source, name?, cameraId?, mediaName? }
export const createMission = async (req, res) => {
    const source = req.body?.source;
    if (!MISSION_SOURCES.includes(source)) {
        return res.status(400).json({ success: false, message: `source must be one of ${MISSION_SOURCES.join(", ")}.` });
    }
    if (req.body?.cameraId && !mongoose.isValidObjectId(req.body.cameraId)) {
        return res.status(400).json({ success: false, message: "Unknown camera." });
    }
    const { name, cameraId, mediaName } = req.body;
    const m = await startMission({ source, name, cameraId, mediaName, user: req.user });
    res.status(201).json({ success: true, mission: missionToJSON(m) });
};

const secs = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.min(Number(v), 864000) : undefined);

// POST /api/missions/:id/end   { mediaDuration?, coveredSeconds?, skippedSeconds? }  (video files)
export const endMission = async (req, res) => {
    const m = await findMission(req, res);
    if (!m) return;
    if (m.status !== "ended") {
        m.status = "ended";
        m.endedAt = new Date();
        if (m.source === "video") {
            const duration = secs(req.body?.mediaDuration);
            const covered = secs(req.body?.coveredSeconds) ?? 0;
            const skipped = secs(req.body?.skippedSeconds) ?? 0;
            if (duration) m.mediaDuration = duration;
            m.coveredSeconds = covered;
            m.skippedSeconds = skipped;
            // Within 1.5 s of the end and nothing jumped over = fully analysed.
            m.completed = Boolean(duration) && covered >= duration - 1.5 && skipped < 1;
        }
        await m.save();
    }
    res.json({ success: true, mission: missionToJSON(m) });
};

const rangeStart = (range) => {
    const days = { today: 0, "7d": 7, "30d": 30 }[range];
    if (days === undefined) return null;
    if (days === 0) {
        // Midnight India time.
        const now = new Date();
        const ist = new Date(now.getTime() + 330 * 60000);
        ist.setUTCHours(0, 0, 0, 0);
        return new Date(ist.getTime() - 330 * 60000);
    }
    return new Date(Date.now() - days * 24 * 3600 * 1000);
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET /api/missions?source=&status=&range=today|7d|30d|all&q=&threats=1&page=&limit=
export const listMissions = async (req, res) => {
    const q = {};
    const { source, status, range, threats } = req.query;
    if (MISSION_SOURCES.includes(source)) q.source = source;
    if (["active", "ended"].includes(status)) q.status = status;
    const since = rangeStart(range);
    if (since) q.startedAt = { $gte: since };
    if (threats === "1") q.alertCount = { $gt: 0 };
    if (typeof req.query.q === "string" && req.query.q.trim()) {
        const rx = new RegExp(escapeRegex(req.query.q.trim().slice(0, 60)), "i");
        q.$or = [{ name: rx }, { cameraName: rx }, { mediaName: rx }, { classes: rx }];
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const [missions, total] = await Promise.all([
        Mission.find(q).sort({ startedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
        Mission.countDocuments(q)
    ]);
    res.json({ success: true, missions: missions.map(missionToJSON), total, page, pages: Math.max(Math.ceil(total / limit), 1) });
};

// GET /api/missions/:id   (with its sightings)
export const getMission = async (req, res) => {
    const m = await findMission(req, res);
    if (!m) return;
    const alerts = await Alert.find({ mission: m._id }).sort({ createdAt: 1 }).lean();
    res.json({ success: true, mission: missionToJSON(m), alerts: alerts.map(alertToJSON) });
};

// DELETE /api/missions/:id   (admin; its alerts stay in the alert log)
export const deleteMission = async (req, res) => {
    const m = await findMission(req, res);
    if (!m) return;
    await Alert.updateMany({ mission: m._id }, { mission: null });
    await m.deleteOne();
    res.json({ success: true });
};

// ------------------------------------------------------------
// GET /api/analytics?range=today|7d|30d|all&source=all|drone|webcam|video|image
// Everything is counted from real missions and alerts.
// ------------------------------------------------------------
const TZ = "Asia/Kolkata";

export const analytics = async (req, res) => {
    const since = rangeStart(req.query.range);
    const source = MISSION_SOURCES.includes(req.query.source) ? req.query.source : null;

    const mMatch = {};
    if (since) mMatch.startedAt = { $gte: since };
    if (source) mMatch.source = source;

    const aMatch = {};
    if (since) aMatch.createdAt = { $gte: since };
    if (source) aMatch.missionSource = source;

    const day = (field) => ({ $dateToString: { format: "%Y-%m-%d", date: field, timezone: TZ } });

    const [mTotals, mPerDay, mBySource, objects, aTotals, aPerDay, byAnimal, byLevel, byCamera, byHour, active] = await Promise.all([
        Mission.aggregate([{ $match: mMatch }, {
            $group: { _id: null, missions: { $sum: 1 }, frames: { $sum: "$framesScanned" }, detections: { $sum: "$detections" }, threatFrames: { $sum: "$threatFrames" } }
        }]),
        Mission.aggregate([{ $match: mMatch }, {
            $group: { _id: day("$startedAt"), missions: { $sum: 1 }, frames: { $sum: "$framesScanned" }, detections: { $sum: "$detections" } }
        }, { $sort: { _id: 1 } }]),
        Mission.aggregate([{ $match: mMatch }, { $group: { _id: "$source", count: { $sum: 1 } } }]),
        Mission.aggregate([{ $match: mMatch }, { $project: { o: { $objectToArray: "$objects" } } }, { $unwind: "$o" },
            { $group: { _id: "$o.k", count: { $sum: "$o.v" } } }, { $sort: { count: -1 } }, { $limit: 12 }]),
        Alert.aggregate([{ $match: aMatch }, { $group: { _id: null, alerts: { $sum: 1 }, sightings: { $sum: { $ifNull: ["$sightings", 1] } } } }]),
        Alert.aggregate([{ $match: aMatch }, { $group: { _id: { d: day("$createdAt"), l: "$level" }, count: { $sum: 1 } } }]),
        Alert.aggregate([{ $match: aMatch }, { $group: { _id: "$primaryThreat", label: { $first: "$primaryLabel" }, count: { $sum: 1 }, sightings: { $sum: { $ifNull: ["$sightings", 1] } } } }, { $sort: { count: -1 } }]),
        Alert.aggregate([{ $match: aMatch }, { $group: { _id: "$level", count: { $sum: 1 } } }]),
        Alert.aggregate([{ $match: aMatch }, { $group: { _id: { $cond: [{ $eq: ["$cameraName", ""] }, "No camera", "$cameraName"] }, count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 10 }]),
        Alert.aggregate([{ $match: aMatch }, { $group: { _id: { $hour: { date: "$createdAt", timezone: TZ } }, count: { $sum: 1 } } }]),
        Alert.countDocuments({ ...aMatch, status: "active" })
    ]);

    // Merge per-day rows from missions and alerts into one timeline.
    const days = new Map();
    const row = (d) => {
        if (!days.has(d)) days.set(d, { date: d, missions: 0, frames: 0, detections: 0, alerts: 0, low: 0, medium: 0, high: 0, critical: 0 });
        return days.get(d);
    };
    for (const r of mPerDay) Object.assign(row(r._id), { missions: r.missions, frames: r.frames, detections: r.detections });
    for (const r of aPerDay) {
        const x = row(r._id.d);
        x.alerts += r.count;
        if (THREAT_LEVELS.includes(r._id.l)) x[r._id.l] += r.count;
    }

    const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: 0 }));
    for (const r of byHour) if (hours[r._id]) hours[r._id].count = r.count;

    const mt = mTotals[0] ?? {};
    const at = aTotals[0] ?? {};
    res.json({
        success: true,
        range: since ? req.query.range : "all",
        source: source ?? "all",
        totals: {
            missions: mt.missions ?? 0,
            frames: mt.frames ?? 0,
            detections: mt.detections ?? 0,
            threatFrames: mt.threatFrames ?? 0,
            alerts: at.alerts ?? 0,
            sightings: at.sightings ?? 0,
            activeAlerts: active
        },
        perDay: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
        bySource: Object.fromEntries(mBySource.map((r) => [r._id, r.count])),
        objects: objects.map((r) => ({ name: r._id, count: r.count })),
        byAnimal: byAnimal.map((r) => ({ key: r._id, label: r.label || r._id, alerts: r.count, sightings: r.sightings })),
        byLevel: Object.fromEntries(THREAT_LEVELS.map((l) => [l, byLevel.find((r) => r._id === l)?.count ?? 0])),
        byCamera: byCamera.map((r) => ({ name: r._id, count: r.count })),
        byHour: hours
    });
};
