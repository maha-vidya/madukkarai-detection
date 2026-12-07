import fs from "fs";
import path from "path";
import crypto from "crypto";
import mongoose from "mongoose";

import Alert from "../models/Alert.js";
import Camera from "../models/Camera.js";
import Mission from "../models/Mission.js";
import { THREAT_LEVELS, levelRank } from "../config/threats.js";
import {
    parseClasses,
    classifyDetections,
    getConfig,
    getDefaultSearch,
    saveConfig,
    saveDefaultSearch,
    summarizeThreats,
    validateConfig
} from "../services/threat.service.js";
import { notifyAlert, channelStatus } from "../services/notify.service.js";
import { detectFile, aiErrorResponse } from "../services/yolo.service.js";
import { startMission, recordFrame } from "./mission.controller.js";

export const ALERT_IMAGE_DIR = path.resolve("uploads", "alerts");

const findCamera = async (cameraId) => {
    if (!cameraId) return null;
    if (!mongoose.isValidObjectId(cameraId)) return undefined;
    return (await Camera.findById(cameraId).lean()) ?? undefined;
};

/**
 * Create the alert (and keep the evidence image) when there is a threat.
 * imageFrom: path of a temp file to move into uploads/alerts, or a Buffer.
 */
const createAlert = async ({ summary, camera, mission, imageFrom, ext, frame, source, user }) => {
    let imageFile = "";
    if (imageFrom) {
        await fs.promises.mkdir(ALERT_IMAGE_DIR, { recursive: true });
        imageFile = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
        const dest = path.join(ALERT_IMAGE_DIR, imageFile);
        if (Buffer.isBuffer(imageFrom)) await fs.promises.writeFile(dest, imageFrom);
        else await fs.promises.rename(imageFrom, dest);
    }

    const alert = await Alert.create({
        ...summary,
        source,
        camera: camera?._id ?? null,
        cameraName: camera?.name ?? "",
        mission: mission?._id ?? null,
        missionSource: mission?.source ?? "",
        location: camera?.location,
        imageFile,
        imageWidth: frame?.w,
        imageHeight: frame?.h,
        createdBy: user?.email ?? ""
    });

    // Notify in the background: the operator gets the alarm immediately.
    notifyAlert(alert).catch((e) => console.error("notifyAlert:", e.message));

    return alert;
};

const LIVE_MERGE_MINUTES = () => Number(process.env.LIVE_MERGE_MINUTES ?? 5);

/**
 * Live / video frames: if the same animal is still active at the same camera
 * (seen within LIVE_MERGE_MINUTES), count another sighting on that alert
 * instead of logging a new one every few seconds. Re-notifies only if the
 * level went up.
 */
const mergeLiveSighting = async ({ summary, camera, mission }) => {
    const minutes = LIVE_MERGE_MINUTES();
    if (!(minutes > 0)) return null;
    const alert = await Alert.findOne({
        status: "active",
        camera: camera?._id ?? null,
        mission: mission?._id ?? null,
        primaryThreat: summary.primaryThreat,
        lastSeenAt: { $gte: new Date(Date.now() - minutes * 60000) }
    }).sort({ lastSeenAt: -1 });
    if (!alert) return null;

    const raised = levelRank(summary.level) > levelRank(alert.level);
    alert.sightings = (alert.sightings || 1) + 1;
    alert.lastSeenAt = new Date();
    for (const [k, n] of Object.entries(summary.counts)) {
        if (n > (alert.counts.get(k) ?? 0)) alert.counts.set(k, n);
    }
    if (raised) {
        alert.level = summary.level;
        alert.detections = summary.detections;
    }
    await alert.save();
    if (raised) notifyAlert(alert).catch((e) => console.error("notifyAlert:", e.message));
    return alert;
};

// POST /api/threat/detect   (multipart: file, classes?, cameraId?, mode?, missionId?)
// mode=live: frames from a drone / webcam / video mission (repeat sightings are merged).
// missionId: the running mission the frame belongs to. Without one, a single
// image check becomes its own (already ended) mission in the Mission Report.
// YOLOE searches ONLY `classes` ("elephant, tiger"). Empty -> standard model.
// An alarm is raised only for found classes that are configured threat animals.
export const detectThreat = async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ success: false, message: "No image uploaded." });
    }

    let moved = false;
    try {
        const camera = await findCamera(req.body?.cameraId);
        if (camera === undefined) {
            return res.status(400).json({ success: false, message: "Unknown camera." });
        }

        let mission = null;
        const missionId = req.body?.missionId;
        if (missionId) {
            mission = mongoose.isValidObjectId(missionId) ? await Mission.findById(missionId).lean() : null;
            if (!mission) return res.status(400).json({ success: false, message: "Unknown mission." });
            if (mission.status !== "active") return res.status(409).json({ success: false, message: "This mission has ended. Start a new one." });
        }

        const config = await getConfig();
        const classes = parseClasses(req.body?.classes);

        let ai;
        try {
            ai = await detectFile(req.file, classes);
        } catch (error) {
            const { status, message } = aiErrorResponse(error);
            console.error("Threat detection failed:", error.message);
            return res.status(status).json({ success: false, message });
        }

        const classified = classifyDetections(ai.detections, config);
        const summary = summarizeThreats(classified);

        const isLive = req.body?.mode === "live";
        if (!mission && !isLive) {
            mission = await startMission({
                source: "image",
                cameraId: camera?._id,
                classes,
                mediaName: req.file.originalname,
                user: req.user,
                ended: true
            });
        }

        let alert = null;
        let merged = false;
        if (summary && isLive) {
            alert = await mergeLiveSighting({ summary, camera, mission });
            merged = Boolean(alert);
        }
        if (summary && !alert) {
            const ext = path.extname(req.file.originalname || "").toLowerCase().match(/^\.(jpe?g|png|webp|bmp)$/)
                ? path.extname(req.file.originalname).toLowerCase()
                : ".jpg";
            alert = await createAlert({
                summary,
                camera,
                mission,
                imageFrom: req.file.path,
                ext,
                frame: { w: ai.frame_w, h: ai.frame_h },
                source: isLive ? "live" : "upload",
                user: req.user
            });
            moved = true;
        }

        if (mission) {
            await recordFrame(mission, { detections: classified, summary, newAlert: Boolean(alert) && !merged });
        }

        return res.status(200).json({
            success: true,
            missionId: mission?._id ?? null,
            threat: summary
                ? { level: summary.level, primaryThreat: summary.primaryThreat, primaryLabel: summary.primaryLabel, counts: summary.counts }
                : null,
            alertId: alert?._id ?? null,
            merged,
            detections: classified,
            prompt: classes,
            frame: { w: ai.frame_w, h: ai.frame_h },
            engine: ai.engine ?? "unknown"
        });
    } finally {
        if (!moved) fs.promises.unlink(req.file.path).catch(() => {});
    }
};

// POST /api/threat/ingest   (JSON, header X-Ingest-Key)
// For live cameras / the AI service to push detections without a user login:
// { cameraId, detections: [{class, confidence, bbox}], frameW?, frameH?, imageBase64? }
export const ingestDetections = async (req, res) => {
    const camera = await findCamera(req.body?.cameraId);
    if (camera === undefined) {
        return res.status(400).json({ success: false, message: "Unknown camera." });
    }

    const config = await getConfig();
    const classified = classifyDetections(req.body?.detections, config);
    const summary = summarizeThreats(classified);
    if (!summary) return res.status(200).json({ success: true, threat: null, alertId: null });

    let image = null;
    let ext = ".jpg";
    if (typeof req.body?.imageBase64 === "string" && req.body.imageBase64.length) {
        image = Buffer.from(req.body.imageBase64.replace(/^data:image\/\w+;base64,/, ""), "base64");
        const jpeg = image[0] === 0xff && image[1] === 0xd8;
        const png = image[0] === 0x89 && image[1] === 0x50;
        if (!jpeg && !png) return res.status(400).json({ success: false, message: "imageBase64 must be a JPEG or PNG." });
        ext = jpeg ? ".jpg" : ".png";
    }

    const alert = await createAlert({
        summary,
        camera,
        imageFrom: image,
        ext,
        frame: { w: Number(req.body.frameW) || undefined, h: Number(req.body.frameH) || undefined },
        source: "ingest"
    });

    return res.status(201).json({ success: true, threat: { level: summary.level, primaryThreat: summary.primaryThreat }, alertId: alert._id });
};

// GET /api/threat/config
export const getThreatConfig = async (req, res) => {
    const config = await getConfig();
    const ch = channelStatus();
    res.json({
        success: true,
        config,
        levels: THREAT_LEVELS,
        defaultSearch: await getDefaultSearch(),
        notifications: { email: ch.email, sms: ch.sms, whatsapp: ch.whatsapp, minLevel: ch.minLevel, cooldownMinutes: ch.cooldownMinutes }
    });
};

// PUT /api/threat/config   (admin)
export const updateThreatConfig = async (req, res) => {
    const { config, error, warning } = validateConfig(req.body);
    if (error) return res.status(400).json({ success: false, message: error });
    await saveConfig(config);
    res.json({ success: true, config, warning });
};

// PUT /api/threat/default-search   (admin)  { search: "elephant, tiger" }
export const updateDefaultSearch = async (req, res) => {
    const { value, error } = await saveDefaultSearch(req.body?.search);
    if (error) return res.status(400).json({ success: false, message: error });
    res.json({ success: true, defaultSearch: value });
};
