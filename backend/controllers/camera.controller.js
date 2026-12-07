import mongoose from "mongoose";

import Camera from "../models/Camera.js";
import { DEFAULT_MAP_CENTER } from "../config/threats.js";

const pick = (b = {}) => {
    const out = {};
    if (b.name !== undefined) out.name = String(b.name).trim();
    if (b.description !== undefined) out.description = String(b.description);
    if (b.type !== undefined) out.type = b.type;
    if (b.active !== undefined) out.active = Boolean(b.active);
    if (b.location !== undefined) out.location = { lat: Number(b.location?.lat), lng: Number(b.location?.lng) };
    return out;
};

const sendValidation = (res, error) =>
    res.status(400).json({ success: false, message: Object.values(error.errors ?? {})[0]?.message || error.message });

export const listCameras = async (req, res) => {
    const cameras = await Camera.find().sort({ name: 1 }).lean();
    res.json({ success: true, cameras, mapCenter: DEFAULT_MAP_CENTER });
};

export const createCamera = async (req, res) => {
    try {
        const camera = await Camera.create(pick(req.body));
        res.status(201).json({ success: true, camera });
    } catch (error) {
        if (error.name === "ValidationError") return sendValidation(res, error);
        throw error;
    }
};

export const updateCamera = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: "Camera not found." });
    try {
        const camera = await Camera.findByIdAndUpdate(req.params.id, pick(req.body), { new: true, runValidators: true });
        if (!camera) return res.status(404).json({ success: false, message: "Camera not found." });
        res.json({ success: true, camera });
    } catch (error) {
        if (error.name === "ValidationError" || error.name === "CastError") return sendValidation(res, error);
        throw error;
    }
};

export const deleteCamera = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: "Camera not found." });
    const camera = await Camera.findByIdAndDelete(req.params.id);
    if (!camera) return res.status(404).json({ success: false, message: "Camera not found." });
    // Past alerts keep cameraName + location, so the log stays readable.
    res.json({ success: true });
};
