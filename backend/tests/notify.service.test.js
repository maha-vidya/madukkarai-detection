import { test } from "node:test";
import assert from "node:assert/strict";

import { channelStatus, formatMessage } from "../services/notify.service.js";

test("alert message has level, counts, place, IST time and map link", () => {
    process.env.APP_URL = "https://watch.example.org/";
    const msg = formatMessage({
        level: "critical",
        counts: new Map([["elephant", 3], ["wild_boar", 1]]),
        cameraName: "Rail Km 12 - Madukkarai",
        location: { lat: 10.9037, lng: 76.9618 },
        createdAt: "2026-12-07T09:30:00Z"
    });
    assert.match(msg, /\[CRITICAL\]/);
    assert.match(msg, /3 elephant, 1 wild boar detected at Rail Km 12 - Madukkarai/);
    assert.match(msg, /3:00:00\s?pm IST/i);
    assert.match(msg, /maps\.google\.com\/\?q=10\.9037,76\.9618/);
    assert.match(msg, /https:\/\/watch\.example\.org\/alerts/);
});

test("channels switch on only when fully configured", () => {
    for (const k of Object.keys(process.env)) if (/^(SMTP_|TWILIO_|ALERT_)/.test(k)) delete process.env[k];
    assert.deepEqual(
        [channelStatus().email, channelStatus().sms, channelStatus().whatsapp],
        [false, false, false]
    );
    Object.assign(process.env, {
        SMTP_HOST: "smtp.example.com", ALERT_EMAIL_TO: "a@example.com",
        TWILIO_ACCOUNT_SID: "AC1", TWILIO_AUTH_TOKEN: "t", TWILIO_WHATSAPP_FROM: "+14155238886", ALERT_WHATSAPP_TO: "+919800000000"
    });
    const s = channelStatus();
    assert.equal(s.email, true);
    assert.equal(s.sms, false); // no TWILIO_SMS_FROM / ALERT_SMS_TO
    assert.equal(s.whatsapp, true);
    assert.equal(s.minLevel, "high");
    assert.equal(s.cooldownMinutes, 10);
});
