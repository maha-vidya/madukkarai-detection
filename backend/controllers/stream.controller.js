import {
    FEEDS,
    applyDronePath,
    ensureDronePath,
    getDroneUrl,
    listFeeds,
    maskUrl,
    saveDroneUrl,
    validateStreamUrl,
    whepOffer
} from "../services/stream.service.js";

const OFFLINE_MSG =
    "Video server (MediaMTX) is not running. Start it (see README: Drone video), then try again.";

// GET /api/stream/feeds
export const getFeeds = async (req, res) => {
    const droneUrl = maskUrl(await getDroneUrl());
    try {
        await ensureDronePath();
        const feeds = await listFeeds();
        res.json({ success: true, mediamtx: "online", feeds, droneUrl, pushPath: "push" });
    } catch (error) {
        console.error("MediaMTX:", error.message);
        res.json({
            success: true,
            mediamtx: "offline",
            feeds: FEEDS.map((f) => ({ ...f, ready: false, readers: 0 })),
            droneUrl,
            pushPath: "push"
        });
    }
};

// PUT /api/stream/drone   { url }   (admin)
export const setDroneUrl = async (req, res) => {
    const { url, error } = validateStreamUrl(req.body?.url);
    if (error) return res.status(400).json({ success: false, message: error });
    await saveDroneUrl(url);
    let warning;
    try {
        await applyDronePath(url);
    } catch (e) {
        console.error("MediaMTX:", e.message);
        warning = "Saved. The video server (MediaMTX) is not running; the address is applied when it starts.";
    }
    res.json({ success: true, droneUrl: maskUrl(url), warning });
};

// POST /api/stream/whep/:feed   (body: SDP offer, Content-Type application/sdp)
export const whep = async (req, res) => {
    const feed = req.params.feed;
    if (!FEEDS.some((f) => f.name === feed)) {
        return res.status(404).json({ success: false, message: "Unknown feed." });
    }
    if (typeof req.body !== "string" || !req.body.startsWith("v=")) {
        return res.status(400).json({ success: false, message: "Expected an SDP offer." });
    }
    try {
        if (feed === "drone" && !(await ensureDronePath())) {
            return res.status(409).json({
                success: false,
                message: "No drone camera address set. Enter it under Settings → Connected drone."
            });
        }
        const { status, answer } = await whepOffer(feed, req.body);
        if (status === 201 || status === 200) {
            return res.status(201).type("application/sdp").send(answer);
        }
        const message =
            status === 404
                ? feed === "push"
                    ? "Nothing is being pushed yet. Start the live stream in the drone app."
                    : "The drone camera is not sending video. Check the address and that the drone is on the same network."
                : `Video server refused the connection (HTTP ${status}).`;
        return res.status(status === 404 ? 404 : 502).json({ success: false, message });
    } catch (error) {
        const timeout = error.name === "TimeoutError" || error.name === "AbortError";
        console.error("WHEP:", error.message);
        return res.status(timeout ? 504 : 502).json({
            success: false,
            message: timeout ? "The drone camera did not answer in time." : OFFLINE_MSG
        });
    }
};
