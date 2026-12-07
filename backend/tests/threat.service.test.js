// Run: npm test
// Fixture = real YOLOE (yoloe-11s-seg) output for ImageNet sample photos,
// using the default prompt from buildPrompt(defaultConfig()).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";

import {
    buildPrompt,
    classifyDetections,
    defaultConfig,
    summarizeThreats,
    validateConfig
} from "../services/threat.service.js";

const fixtures = JSON.parse(fs.readFileSync(new URL("./fixtures/yoloe-sample-outputs.json", import.meta.url)));
const cfg = defaultConfig();
const verdict = (name) => summarizeThreats(classifyDetections(fixtures[name], cfg));

test("real YOLOE outputs map to the right threat", () => {
    const expected = {
        Indian_elephant: ["elephant", "critical"],
        African_elephant: ["elephant", "critical"],
        tiger: ["tiger", "high"],
        leopard: ["leopard", "high"],
        wild_boar: ["wild_boar", "medium"],
        bison: ["gaur", "medium"]
    };
    for (const [name, [threat, level]] of Object.entries(expected)) {
        const s = verdict(name);
        assert.ok(s, `${name}: expected a threat`);
        assert.equal(s.primaryThreat, threat, name);
        assert.equal(s.level, level, name);
    }
});

test("harmless look-alikes raise no alarm", () => {
    for (const name of ["horses", "giraffe", "water_buffalo"]) {
        assert.equal(verdict(name), null, name);
    }
});

test("per-animal thresholds drop weak cross-labels", () => {
    // On the bison photo YOLOE also returns a weak "elephant" (0.36) and on the
    // wild-boar photo a weak "gaur" (0.39); both are below those animals' floors.
    const bison = verdict("bison");
    assert.equal(bison.counts.elephant, undefined);
    const boar = verdict("wild_boar");
    assert.deepEqual(boar.counts, { wild_boar: 1 });
});

test("counts every animal and picks the highest level as primary", () => {
    const s = summarizeThreats(classifyDetections([
        { class: "boar", confidence: 0.9, bbox: [0, 0, 1, 1] },
        { class: "elephant", confidence: 0.5, bbox: [0, 0, 1, 1] },
        { class: "Elephant", confidence: 0.6, bbox: [0, 0, 1, 1] },
        { class: "cow", confidence: 0.99, bbox: [0, 0, 1, 1] }
    ], cfg));
    assert.equal(s.primaryThreat, "elephant");
    assert.equal(s.level, "critical");
    assert.deepEqual(s.counts, { wild_boar: 1, elephant: 2 });
    assert.equal(s.detections.length, 3);
});

test("prompt: threats first, then extras, then look-alikes, max 20, no duplicates", () => {
    const p = buildPrompt(cfg, ["Snake", "elephant", "  king   cobra "]);
    assert.equal(p[0], "elephant");
    assert.ok(p.includes("snake") && p.includes("king cobra"));
    assert.equal(new Set(p).size, p.length);
    assert.ok(p.length <= 20);
    assert.ok(p.indexOf("snake") < p.indexOf("cow"));
    assert.equal(buildPrompt(cfg, Array.from({ length: 40 }, (_, i) => `thing ${i}`)).length, 20);
});

test("config validation", () => {
    assert.ok(validateConfig(cfg).config);
    assert.match(validateConfig({ threats: [] }).error, /non-empty/);
    assert.match(validateConfig({ threats: [{ ...cfg.threats[0], level: "extreme" }] }).error, /level/);
    assert.match(validateConfig({ threats: [{ ...cfg.threats[0], minConfidence: 0 }] }).error, /minConfidence/);
    assert.match(
        validateConfig({ threats: [cfg.threats[0], { ...cfg.threats[1], prompts: ["elephant"] }] }).error,
        /used by both/
    );
    // A look-alike that is also a threat prompt is dropped, not double-booked.
    const { config } = validateConfig({ threats: cfg.threats, lookalikes: ["cow", "boar"] });
    assert.deepEqual(config.lookalikes, ["cow"]);
});
