import mongoose from "mongoose";

const cameraSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 100 },
        description: { type: String, default: "", maxlength: 500 },
        type: { type: String, enum: ["drone", "fixed", "thermal", "other"], default: "fixed" },
        location: {
            lat: { type: Number, required: true, min: -90, max: 90 },
            lng: { type: Number, required: true, min: -180, max: 180 }
        },
        active: { type: Boolean, default: true }
    },
    { timestamps: true }
);

export default mongoose.model("Camera", cameraSchema);
