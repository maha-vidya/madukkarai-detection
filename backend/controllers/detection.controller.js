import axios from "axios";
import FormData from "form-data";
import fs from "fs";

const AI_SERVICE_URL = () =>
    (process.env.AI_SERVICE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

const MAX_PROMPT_CLASSES = 20;
const MAX_CLASS_LENGTH = 50;

/**
 * Turn "car, person , boat" into ["car", "person", "boat"].
 * Empty / missing prompt -> [] (use the default trained model).
 */
export const parsePrompt = (raw) => {
    if (typeof raw !== "string") return [];
    const seen = new Set();
    return raw
        .split(",")
        .map((s) => s.trim().replace(/\s+/g, " ").slice(0, MAX_CLASS_LENGTH))
        .filter((s) => s && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()))
        .slice(0, MAX_PROMPT_CLASSES);
};

export const detectImage = async (req, res) => {

    if (!req.file) {
        return res.status(400).json({
            success: false,
            message: "No image uploaded."
        });
    }

    try {

        const classes = parsePrompt(req.body?.prompt);

        const form = new FormData();

        form.append(
            "file",
            fs.createReadStream(req.file.path),
            { filename: req.file.originalname, contentType: req.file.mimetype }
        );

        // Open-vocabulary (YOLOE) mode: only sent when the user typed something.
        if (classes.length) {
            form.append("prompt", classes.join(","));
        }

        const response = await axios.post(
            `${AI_SERVICE_URL()}/detect`,
            form,
            {
                headers: form.getHeaders(),
                timeout: 60000,
                maxBodyLength: Infinity
            }
        );

        return res.status(200).json({
            ...response.data,
            mode: classes.length ? "prompt" : "default",
            prompt: classes
        });

    } catch (error) {

        console.error("Detection failed:", error.message);

        const status = error.response?.status;

        return res.status(status && status < 500 ? status : 502).json({
            success: false,
            message: error.response?.data?.detail
                || error.response?.data?.message
                || "Detection service unavailable."
        });

    } finally {

        // Don't keep user images on disk after they've been forwarded.
        fs.promises.unlink(req.file.path).catch(() => {});

    }

};
