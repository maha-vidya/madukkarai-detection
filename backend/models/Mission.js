import mongoose from "mongoose";

// One scan session: a drone / webcam / video run from start to stop, or a
// single image check. Its sightings are the alerts that point at it.
const missionSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, maxlength: 120 },
        source: { type: String, enum: ["drone", "webcam", "video", "image"], required: true, index: true },
        status: { type: String, enum: ["active", "ended"], default: "active", index: true },
        classes: [String],                 // what YOLOE was asked to find
        camera: { type: mongoose.Schema.Types.ObjectId, ref: "Camera", default: null },
        cameraName: { type: String, default: "" },
        mediaName: { type: String, default: "" },   // video / image file name

        startedAt: { type: Date, default: Date.now, index: true },
        endedAt: Date,
        lastFrameAt: Date,

        // Video files: how much was analysed. completed = played to the end
        // with nothing skipped; false = stopped early or parts skipped.
        mediaDuration: Number,      // seconds
        coveredSeconds: Number,     // furthest point scanned
        skippedSeconds: Number,     // jumped over while scanning
        completed: { type: Boolean, default: null },

        framesScanned: { type: Number, default: 0 },
        threatFrames: { type: Number, default: 0 },
        detections: { type: Number, default: 0 },    // total boxes over all frames
        // Most of each class seen in one frame ("elephant" -> 3).
        objects: { type: Map, of: Number, default: {} },
        alertCount: { type: Number, default: 0 },
        topLevel: { type: String, default: "" },

        createdBy: { type: String, default: "" }
    },
    { timestamps: true }
);

missionSchema.index({ startedAt: -1 });

export default mongoose.model("Mission", missionSchema);
