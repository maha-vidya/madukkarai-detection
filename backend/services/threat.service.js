import Setting from "../models/Setting.js";
import {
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
        // Alert only when at least this many are in one frame (1 = any sighting).
        const minCount = t?.minCount === undefined ? 1 : Number(t.minCount);
        if (!(Number.isInteger(minCount) && minCount >= 1 && minCount <= 50)) {
            return { error: `Threat "${key}": count must be a whole number from 1 to 50.` };
        }
        const enabled = t?.enabled !== false;

        for (const p of prompts) {
            if (promptOwner.has(p)) return { error: `Prompt "${p}" is used by both "${promptOwner.get(p)}" and "${key}".` };
            promptOwner.set(p, key);
        }

        keys.add(key);
        threats.push({ key, label, level, minConfidence, minCount, enabled, prompts });
    }

    if (!threats.some((t) => t.enabled)) return { error: "Keep at least one rule switched on." };
    if (threats.filter((t) => t.enabled).length > MAX_PROMPT_CLASSES) {
        return { error: `At most ${MAX_PROMPT_CLASSES} rules can be on at once.` };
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
    config.threats
        .filter((t) => t.enabled !== false)
        .forEach((t) => t.prompts.forEach((p) => byPrompt.set(p, t)));

    const list = Array.isArray(detections) ? detections : [];
    const confident = list.map((d) => {
        const threat = byPrompt.get(norm(d.class ?? d.className));
        return threat && (Number(d.confidence) || 0) >= threat.minConfidence ? threat : null;
    });
    // "Count >= N" rules: how many of each animal cleared its confidence in this frame.
    const perThreat = {};
    confident.forEach((t) => t && (perThreat[t.key] = (perThreat[t.key] ?? 0) + 1));

    return list.map((d, i) => {
        const className = String(d.class ?? d.className ?? "");
        const confidence = Number(d.confidence) || 0;
        const threat = confident[i];
        const isThreat = Boolean(threat && perThreat[threat.key] >= (threat.minCount ?? 1));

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

/**
 * The fixed list YOLOE searches: one name per switched-on alert rule
 * (its first "counts as" name), e.g. "elephant, tiger, leopard, gaur, wild boar".
 * Operators cannot change it; admins change the animals in Alert Rules.
 */
export const searchClasses = (config) =>
    parseClasses(config.threats.filter((t) => t.enabled !== false).map((t) => t.prompts[0]).filter(Boolean));
