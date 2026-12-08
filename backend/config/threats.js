// ============================================================
// Madukkarai animal-threat rules.
//
// YOLOE searches ONLY these animals (the first "prompts" name of each), so
// operators cannot add other classes. These rules also decide the alarm:
//
// prompts:       class names that count as this animal (e.g. typing
//                "boar" or "wild boar" both mean the wild-boar threat).
// minConfidence: per-animal alarm floor. Zero-shot scores vary a lot per
//                animal, so one global threshold does not work.
//
// Admins can change all of this at runtime: PUT /api/threat/config.
// ============================================================

export const THREAT_LEVELS = ["low", "medium", "high", "critical"];

export const levelRank = (level) => THREAT_LEVELS.indexOf(level);

export const DEFAULT_THREATS = [
    { key: "elephant", label: "Elephant", level: "critical", minConfidence: 0.4, minCount: 1, enabled: true, prompts: ["elephant"] },
    { key: "tiger", label: "Tiger", level: "high", minConfidence: 0.3, minCount: 1, enabled: true, prompts: ["tiger"] },
    { key: "leopard", label: "Leopard", level: "high", minConfidence: 0.15, minCount: 1, enabled: true, prompts: ["leopard", "panther"] },
    { key: "gaur", label: "Gaur (Indian bison)", level: "medium", minConfidence: 0.5, minCount: 1, enabled: true, prompts: ["gaur", "bison"] },
    { key: "wild_boar", label: "Wild boar", level: "medium", minConfidence: 0.35, minCount: 1, enabled: true, prompts: ["wild boar", "boar", "hog"] }
];

// The AI service accepts at most 20 class names per request.
export const MAX_PROMPT_CLASSES = 20;

// Default map centre: Madukkarai, Coimbatore district, Tamil Nadu.
export const DEFAULT_MAP_CENTER = { lat: 10.9037, lng: 76.9618 };
