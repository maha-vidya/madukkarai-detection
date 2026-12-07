import Setting from "../models/Setting.js";
import {
    DEFAULT_SEARCH,
    DEFAULT_THREATS,
    MAX_PROMPT_CLASSES,
    THREAT_LEVELS,
    levelRank
} from "../config/threats.js";

const CONFIG_KEY = "threatConfig";

const norm = (s) => String(s ?? "").trim().replace(/\s+/g, " ").toLowerCase();

export const defaultConfig = () => ({
    threats: structuredClone(DEFAULT_THREATS)
});

/**
 * Validate an admin-submitted config. Returns { config } or { error }.
 */
export const validateConfig = (input) => {
    if (!input || !Array.isArray(input.threats) || input.threats.length === 0) {
        return { error: "threats must be a non-empty array." };
    }

    const keys = new Set();
    const promptOwner = new Map();
    const threats = [];

    for (const t of input.threats) {
        const key = norm(t?.key).replace(/[^a-z0-9_]/g, "_");
        const label = String(t?.label ?? "").trim().slice(0, 60);
        const level = norm(t?.level);
        const minConfidence = Number(t?.minConfidence);
        const prompts = [...new Set((Array.isArray(t?.prompts) ? t.prompts : []).map(norm).filter(Boolean))]
            .map((p) => p.slice(0, 50));

        if (!key || keys.has(key)) return { error: `Invalid or duplicate threat key "${t?.key}".` };
        if (!label) return { error: `Threat "${key}" needs a label.` };
        if (!THREAT_LEVELS.includes(level)) return { error: `Threat "${key}": level must be one of ${THREAT_LEVELS.join(", ")}.` };
        if (!(minConfidence > 0 && minConfidence <= 1)) return { error: `Threat "${key}": minConfidence must be in (0, 1].` };
        if (prompts.length === 0) return { error: `Threat "${key}" needs at least one prompt.` };

        for (const p of prompts) {
            if (promptOwner.has(p)) return { error: `Prompt "${p}" is used by both "${promptOwner.get(p)}" and "${key}".` };
            promptOwner.set(p, key);
        }

        keys.add(key);
        threats.push({ key, label, level, minConfidence, prompts });
    }

    return { config: { threats } };
};

export const getConfig = async () => {
    const doc = await Setting.findOne({ key: CONFIG_KEY }).lean();
    if (!doc) return defaultConfig();
    const { config } = validateConfig(doc.value);
    return config ?? defaultConfig();
};

export const saveConfig = async (config) => {
    await Setting.findOneAndUpdate(
        { key: CONFIG_KEY },
        { value: config },
        { upsert: true, new: true }
    );
};

/**
 * The classes YOLOE will search for: exactly what the operator typed
 * ("elephant, Tiger ,, elephant" -> ["elephant", "tiger"]), nothing added.
 * Empty -> [] (the AI service then uses its standard trained model).
 */
export const parseClasses = (raw) => {
    const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(",") : [];
    const seen = new Set();
    const out = [];
    for (const item of list) {
        const n = norm(item).slice(0, 50);
        if (n && !seen.has(n)) {
            seen.add(n);
            out.push(n);
        }
    }
    return out.slice(0, MAX_PROMPT_CLASSES);
};

/**
 * Tag each detection with its threat (if any). A detection is a threat only
 * if its class maps to a configured animal AND it clears that animal's
 * minConfidence.
 */
export const classifyDetections = (detections, config) => {
    const byPrompt = new Map();
    config.threats.forEach((t) => t.prompts.forEach((p) => byPrompt.set(p, t)));

    return (Array.isArray(detections) ? detections : []).map((d) => {
        const className = String(d.class ?? d.className ?? "");
        const confidence = Number(d.confidence) || 0;
        const threat = byPrompt.get(norm(className));
        const isThreat = Boolean(threat && confidence >= threat.minConfidence);

        return {
            className,
            confidence,
            bbox: Array.isArray(d.bbox) ? d.bbox.slice(0, 4).map(Number) : [],
            isThreat,
            threatKey: isThreat ? threat.key : null,
            threatLabel: isThreat ? threat.label : null,
            level: isThreat ? threat.level : null
        };
    });
};

/**
 * Summarise the threat detections: overall level, primary animal, counts.
 * Returns null when there is no threat.
 */
export const summarizeThreats = (classified) => {
    const threats = classified.filter((d) => d.isThreat);
    if (threats.length === 0) return null;

    const counts = {};
    let primary = threats[0];
    for (const t of threats) {
        counts[t.threatKey] = (counts[t.threatKey] ?? 0) + 1;
        if (
            levelRank(t.level) > levelRank(primary.level) ||
            (t.level === primary.level && t.confidence > primary.confidence)
        ) {
            primary = t;
        }
    }

    return {
        level: primary.level,
        primaryThreat: primary.threatKey,
        primaryLabel: primary.threatLabel,
        counts,
        detections: threats
    };
};

// Default text of the "what to search" box (Settings -> Mission defaults).
const SEARCH_KEY = "defaultSearch";

export const getDefaultSearch = async () => {
    const doc = await Setting.findOne({ key: SEARCH_KEY }).lean();
    return typeof doc?.value === "string" ? doc.value : DEFAULT_SEARCH;
};

export const saveDefaultSearch = async (raw) => {
    const classes = parseClasses(raw);
    if (!classes.length) return { error: "Type at least one animal to search for." };
    const value = classes.join(", ");
    await Setting.findOneAndUpdate({ key: SEARCH_KEY }, { value }, { upsert: true, new: true });
    return { value };
};
