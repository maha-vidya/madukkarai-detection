import { test } from "node:test";
import assert from "node:assert/strict";

import { maskUrl, validateStreamUrl } from "../services/stream.service.js";

test("accepts RTSP / RTMP camera addresses", () => {
    for (const u of ["rtsp://192.168.144.25:8554/main.264", "rtmp://10.0.0.2/live/x", "rtsps://cam.local/s"]) {
        assert.equal(validateStreamUrl(u).url, u);
    }
});

test("empty clears the address", () => {
    assert.deepEqual(validateStreamUrl("  "), { url: "" });
});

test("rejects other schemes and junk", () => {
    for (const u of ["http://nope", "file:///etc/passwd", "192.168.1.5", "rtsp://"]) {
        assert.ok(validateStreamUrl(u).error, u);
    }
});

test("hides the camera password", () => {
    assert.equal(maskUrl("rtsp://admin:secret@192.168.144.25:8554/main.264"), "rtsp://admin:****@192.168.144.25:8554/main.264");
    assert.equal(maskUrl("rtsp://192.168.144.25/x"), "rtsp://192.168.144.25/x");
});
