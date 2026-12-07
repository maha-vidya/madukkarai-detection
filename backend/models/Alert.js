import mongoose from "mongoose";

import { THREAT_LEVELS } from "../config/threats.js";

const threatDetectionSchema = new mongoose.Schema(
    {
        className: String,          // what YOLOE said ("boar")
        threatKey: String,          // our animal key ("wild_boar")
        threatLabel: String,        // "Wild boar"
        level: { type: String, enum: THREAT_LEVELS },
        confidence: Number,
        bbox: [Number]              // [x1, y1, x2, y2] in image pixels
    },
    { _id: false }
);

const notificationSchema = new mongoose.Schema(
    {
        channel: { type: String, enum: ["email", "sms", "whatsapp"] },
        status: { type: String, enum: ["sent", "failed", "skipped"] },
        detail: String,
        at: { type: Date, default: Date.now }
    },
    { _id: false }
);

const alertSchema = new mongoose.Schema(
    {
        level: { type: String, enum: THREAT_LEVELS, required: true, index: true },
        // Highest-level animal in this alert, and a per-animal count.
        primaryThreat: { type: String, required: true },
        primaryLabel: String,
        counts: { type: Map, of: Number, default: {} },
        detections: [threatDetectionSchema],

        source: { type: String, enum: ["upload", "live", "ingest"], default: "upload" },
        // Live / video scanning: repeat sightings update one alert instead of creating many.
        sightings: { type: Number, default: 1 },
        lastSeenAt: { type: Date, default: Date.now },
        camera: { type: mongoose.Schema.Types.ObjectId, ref: "Camera", default: null, index: true },
        mission: { type: mongoose.Schema.Types.ObjectId, ref: "Mission", default: null, index: true },
        missionSource: { type: String, default: "" },   // drone / webcam / video / image (for analytics filters)
        cameraName: { type: String, default: "" },
        location: { lat: Number, lng: Number },

        imageFile: { type: String, default: "" },   // file name in uploads/alerts
        imageWidth: Number,
        imageHeight: Number,

        status: { type: String, enum: ["active", "acknowledged"], default: "active", index: true },
        acknowledgedBy: { type: String, default: "" },
        acknowledgedAt: Date,
        note: { type: String, default: "", maxlength: 1000 },

        notifications: [notificationSchema],
        createdBy: { type: String, default: "" }
    },
    { timestamps: true }
);

alertSchema.index({ createdAt: -1 });

export default mongoose.model("Alert", alertSchema);
