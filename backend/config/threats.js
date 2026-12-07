// ============================================================
// Madukkarai animal-threat defaults.
//
// prompts:       names sent to YOLOE. Several names per animal help: e.g.
//                "boar" scored 0.90 on a wild-boar photo where "wild boar"
//                alone was mislabelled as gaur.
// minConfidence: per-animal alert floor, tuned on sample photos (see
//                ai-service-patch/README.md). Zero-shot scores vary a lot
//                per animal, so one global threshold does not work.
// LOOKALIKES:    harmless animals also sent to YOLOE so they get their own
//                label instead of being forced into the nearest threat
//                (without them buffalo / horses came back as "gaur").
//
// Admins can change all of this at runtime: PUT /api/threat/config.
// ============================================================

export const THREAT_LEVELS = ["low", "medium", "high", "critical"];

export const levelRank = (level) => THREAT_LEVELS.indexOf(level);

export const DEFAULT_THREATS = [
    { key: "elephant", label: "Elephant", level: "critical", minConfidence: 0.4, prompts: ["elephant"] },
    { key: "tiger", label: "Tiger", level: "high", minConfidence: 0.3, prompts: ["tiger"] },
    { key: "leopard", label: "Leopard", level: "high", minConfidence: 0.15, prompts: ["leopard", "panther"] },
    { key: "gaur", label: "Gaur (Indian bison)", level: "medium", minConfidence: 0.5, prompts: ["gaur", "bison"] },
    { key: "wild_boar", label: "Wild boar", level: "medium", minConfidence: 0.35, prompts: ["wild boar", "boar", "hog"] }
];

export const DEFAULT_LOOKALIKES = ["cow", "water buffalo", "horse", "deer", "dog", "goat", "person"];

// The AI service accepts at most 20 class names per request.
export const MAX_PROMPT_CLASSES = 20;

// Default map centre: Madukkarai, Coimbatore district, Tamil Nadu.
export const DEFAULT_MAP_CENTER = { lat: 10.9037, lng: 76.9618 };
