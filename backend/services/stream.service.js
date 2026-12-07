import Setting from "../models/Setting.js";

// Drone video goes drone -> MediaMTX -> browser (WebRTC/WHEP). See deploy/mediamtx.yml.
export const FEEDS = [
    { name: "drone", label: "Drone camera (RTSP)" },
    { name: "push", label: "Pushed stream (RTMP)" }
];

const SETTING_KEY = "droneStream";
const PROTOCOLS = ["rtsp:", "rtsps:", "rtmp:", "rtmps:"];

const trim = (u) => u.replace(/\/+$/, "");
export const mediamtxApiUrl = () => trim(process.env.MEDIAMTX_API_URL || "http://127.0.0.1:9997");
export const mediamtxWhepUrl = () => trim(process.env.MEDIAMTX_WHEP_URL || "http://127.0.0.1:8889");

/** "" clears the address. Returns { url } or { error }. */
export const validateStreamUrl = (raw) => {
    const s = String(raw ?? "").trim();
    if (!s) return { url: "" };
    if (s.length > 500) return { error: "Address is too long." };
    let u;
    try {
        u = new URL(s);
    } catch {
        return { error: "Enter a full address, e.g. rtsp://192.168.144.25:8554/main.264" };
    }
    if (!PROTOCOLS.includes(u.protocol) || !u.hostname) {
        return { error: "The address must start with rtsp:// (or rtsps://, rtmp://) and include the camera's IP." };
    }
    return { url: s };
};

/** Hide the password of rtsp://user:pass@host/... */
export const maskUrl = (s) => {
    if (!s) return "";
    try {
        const u = new URL(s);
        if (u.password) u.password = "****";
        return u.toString();
    } catch {
        return s;
    }
};

export const getDroneUrl = async () =>
    (await Setting.findOne({ key: SETTING_KEY }).lean())?.value?.url ?? "";

export const saveDroneUrl = (url) =>
    Setting.findOneAndUpdate({ key: SETTING_KEY }, { value: { url } }, { upsert: true });

const mtx = async (method, path, body) => {
    const res = await fetch(mediamtxApiUrl() + path, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(4000)
    });
    if (!res.ok) {
        const text = await res.text().catch(() => "");
        const err = new Error(`MediaMTX ${res.status}: ${text.slice(0, 200)}`);
        err.status = res.status;
        throw err;
    }
    return res.status === 204 ? null : res.json().catch(() => null);
};

const pathConf = (url) =>
    url ? { source: url, sourceOnDemand: true } : { source: "publisher", sourceOnDemand: false };

/** Point MediaMTX's "drone" path at the saved camera address (in memory on MediaMTX). */
export const applyDronePath = async (url) => {
    try {
        await mtx("PATCH", "/v3/config/paths/patch/drone", pathConf(url));
    } catch (e) {
        if (e.status !== 404) throw e;
        await mtx("POST", "/v3/config/paths/add/drone", pathConf(url));
    }
};

/** Re-apply if MediaMTX restarted and lost the address. */
export const ensureDronePath = async () => {
    const url = await getDroneUrl();
    let current = null;
    try {
        current = await mtx("GET", "/v3/config/paths/get/drone");
    } catch (e) {
        if (e.status !== 404) throw e;
    }
    if (current?.source !== pathConf(url).source) await applyDronePath(url);
    return url;
};

/** Feeds with "ready" (video arriving now). Throws if MediaMTX is unreachable. */
export const listFeeds = async () => {
    const data = await mtx("GET", "/v3/paths/list?itemsPerPage=100");
    const items = new Map((data?.items ?? []).map((p) => [p.name, p]));
    return FEEDS.map((f) => {
        const p = items.get(f.name);
        return {
            ...f,
            ready: Boolean(p?.ready),
            readers: Array.isArray(p?.readers) ? p.readers.length : 0
        };
    });
};

/** One-shot WHEP handshake: SDP offer in, { status, answer } out. */
export const whepOffer = async (feed, sdp) => {
    const res = await fetch(`${mediamtxWhepUrl()}/${feed}/whep`, {
        method: "POST",
        headers: { "Content-Type": "application/sdp" },
        body: sdp,
        // An on-demand RTSP source needs a few seconds to start.
        signal: AbortSignal.timeout(20000)
    });
    return { status: res.status, answer: await res.text() };
};
