import mongoose from "mongoose";

import Alert from "../models/Alert.js";
import Camera from "../models/Camera.js";

export const getDashboardStats = async (req, res) => {
    const day = new Date(Date.now() - 24 * 3600 * 1000);
    const [activeAlerts, todayDetections, totalDetections, cameras] = await Promise.all([
        Alert.countDocuments({ status: "active" }),
        Alert.countDocuments({ createdAt: { $gte: day } }),
        Alert.countDocuments({}),
        Camera.countDocuments({ active: true })
    ]);

    res.status(200).json({
        success: true,
        backend: "Online",
        database: mongoose.connection.readyState === 1 ? "Connected" : "Disconnected",
        model: "YOLOE (open-vocabulary)",
        activeAlerts,
        todayDetections,
        totalDetections,
        cameras
    });
};
