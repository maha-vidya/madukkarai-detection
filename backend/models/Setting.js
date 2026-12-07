import mongoose from "mongoose";

// Small key/value store for runtime-editable settings (e.g. threat config).
const settingSchema = new mongoose.Schema(
    {
        key: { type: String, required: true, unique: true },
        value: { type: mongoose.Schema.Types.Mixed, required: true }
    },
    { timestamps: true }
);

export default mongoose.model("Setting", settingSchema);
