import mongoose from "mongoose";

const detectionSchema = new mongoose.Schema({

    fileName: {
        type: String,
        required: true
    },

    fileType: {
        type: String,
        enum: ["image", "video", "live"],
        required: true
    },

    detectedObject: {
        type: String,
        required: true
    },

    confidence: {
        type: Number,
        required: true
    },

    threatLevel: {
        type: String,
        enum: ["Low", "Medium", "High"],
        default: "Low"
    },

    imageUrl: {
        type: String,
        default: ""
    },

    detectedAt: {
        type: Date,
        default: Date.now
    },

    detectedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
    }

});

export default mongoose.model("Detection", detectionSchema);