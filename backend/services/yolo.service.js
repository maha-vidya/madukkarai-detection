import axios from "axios";
import FormData from "form-data";
import fs from "fs";

export const aiServiceUrl = () =>
    (process.env.AI_SERVICE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

/**
 * Send an image file to the AI service's /detect.
 * classes: YOLOE prompt (array of names); empty -> trained default model.
 */
export const detectFile = async ({ path, originalname, mimetype }, classes = [], conf) => {
    const form = new FormData();
    form.append("file", fs.createReadStream(path), { filename: originalname || "image.jpg", contentType: mimetype });
    if (classes.length) form.append("prompt", classes.join(","));
    if (conf != null) form.append("conf", String(conf));

    const { data } = await axios.post(`${aiServiceUrl()}/detect`, form, {
        headers: form.getHeaders(),
        // First YOLOE request downloads/loads the model; allow for it.
        timeout: Number(process.env.AI_TIMEOUT_MS || 120000),
        maxBodyLength: Infinity
    });

    if (data?.success === false) {
        const err = new Error(data.error || "AI service could not process the image.");
        err.status = 422;
        throw err;
    }
    return data;
};

/** Turn an axios / AI error into { status, message } for the client. */
export const aiErrorResponse = (error) => {
    if (error.status) return { status: error.status, message: error.message };
    const status = error.response?.status;
    return {
        status: status && status < 500 ? status : 502,
        message: error.response?.data?.detail || error.response?.data?.error || error.response?.data?.message ||
            "Detection service unavailable."
    };
};
