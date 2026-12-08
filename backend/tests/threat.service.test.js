// Run: npm test
// Fixture = real YOLOE (yoloe-11s-seg) output for ImageNet sample photos.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";

import {
    parseClasses,
    searchClasses,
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

test("non-threat classes raise no alarm", () => {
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

test("searches exactly the typed classes, nothing added", () => {
    assert.deepEqual(parseClasses("elephant"), ["elephant"]);
    assert.deepEqual(parseClasses(" Elephant, tiger ,, elephant,  wild   boar "), ["elephant", "tiger", "wild boar"]);
    assert.deepEqual(parseClasses(""), []);
    assert.deepEqual(parseClasses(undefined), []);
    assert.equal(parseClasses(Array.from({ length: 40 }, (_, i) => `thing ${i}`)).length, 20);
});

test("a typed synonym maps to its threat animal", () => {
    const s = summarizeThreats(classifyDetections([{ class: "boar", confidence: 0.6, bbox: [0, 0, 1, 1] }], cfg));
    assert.equal(s.primaryThreat, "wild_boar");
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
    // Old saved configs with a look-alike list still load; the list is ignored.
    assert.deepEqual(Object.keys(validateConfig({ ...cfg, lookalikes: ["cow"] }).config), ["threats"]);
});

test("searches only the fixed threat animals, one name each", () => {
    assert.deepEqual(searchClasses(defaultConfig()), ["elephant", "tiger", "leopard", "gaur", "wild boar"]);
});

test("rules are dynamic: switched-off rules are not searched and never alarm", () => {
    const config = defaultConfig();
    config.threats.find((t) => t.key === "tiger").enabled = false;
    assert.deepEqual(searchClasses(config), ["elephant", "leopard", "gaur", "wild boar"]);
    const out = classifyDetections([{ class: "tiger", confidence: 0.9, bbox: [0, 0, 1, 1] }], config);
    assert.equal(out[0].isThreat, false);
});

test("count rule: alarm only when at least N are in the frame", () => {
    const config = defaultConfig();
    config.threats.find((t) => t.key === "wild_boar").minCount = 3;
    const boar = { class: "wild boar", confidence: 0.8, bbox: [0, 0, 1, 1] };
    assert.equal(summarizeThreats(classifyDetections([boar, boar], config)), null);
    assert.equal(summarizeThreats(classifyDetections([boar, boar, boar], config)).counts.wild_boar, 3);
});

test("validation: count range and at least one rule on", () => {
    const config = defaultConfig();
    assert.match(validateConfig({ threats: [{ ...config.threats[0], minCount: 0 }] }).error, /count/);
    assert.match(validateConfig({ threats: config.threats.map((t) => ({ ...t, enabled: false })) }).error, /at least one/);
    assert.equal(validateConfig({ threats: [{ ...config.threats[0], minCount: undefined }] }).config.threats[0].minCount, 1);
});
