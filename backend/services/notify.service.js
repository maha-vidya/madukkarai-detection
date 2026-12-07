import axios from "axios";
import nodemailer from "nodemailer";

import Alert from "../models/Alert.js";
import { levelRank } from "../config/threats.js";

// ============================================================
// Alert notifications. Every channel is optional and switches on only when
// its environment variables are set:
//
//   Email     SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS,
//             MAIL_FROM, ALERT_EMAIL_TO (comma-separated)
//   SMS       TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_SMS_FROM,
//             ALERT_SMS_TO (comma-separated, E.164 e.g. +9198xxxxxxxx)
//   WhatsApp  TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM,
//             ALERT_WHATSAPP_TO (comma-separated, E.164)
//
//   ALERT_NOTIFY_MIN_LEVEL   default "high"  (low | medium | high | critical)
//   ALERT_COOLDOWN_MINUTES   default 10: same animal + same camera within
//                            this window is logged but not re-sent.
//   APP_URL                  link to the dashboard in messages
// ============================================================

const list = (v) => String(v ?? "").split(",").map((s) => s.trim()).filter(Boolean);

export const channelStatus = () => ({
    email: Boolean(process.env.SMTP_HOST && list(process.env.ALERT_EMAIL_TO).length),
    sms: Boolean(
        process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN &&
        process.env.TWILIO_SMS_FROM && list(process.env.ALERT_SMS_TO).length
    ),
    whatsapp: Boolean(
        process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN &&
        process.env.TWILIO_WHATSAPP_FROM && list(process.env.ALERT_WHATSAPP_TO).length
    ),
    minLevel: process.env.ALERT_NOTIFY_MIN_LEVEL || "high",
    cooldownMinutes: Number(process.env.ALERT_COOLDOWN_MINUTES ?? 10)
});

export const formatMessage = (alert) => {
    const counts = Object.entries(alert.counts instanceof Map ? Object.fromEntries(alert.counts) : alert.counts ?? {})
        .map(([k, n]) => `${n} ${k.replace(/_/g, " ")}`)
        .join(", ");
    const where = alert.cameraName || "Unknown camera";
    const time = new Date(alert.createdAt ?? Date.now()).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
    const map = alert.location?.lat != null
        ? `\nMap: https://maps.google.com/?q=${alert.location.lat},${alert.location.lng}`
        : "";
    const link = process.env.APP_URL ? `\nDashboard: ${process.env.APP_URL.replace(/\/+$/, "")}/alerts` : "";

    return `MADUKKARAI ANIMAL ALERT [${alert.level.toUpperCase()}]\n${counts} detected at ${where}\n${time} IST${map}${link}`;
};

let transporter;
const getTransporter = () => {
    transporter ??= nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: String(process.env.SMTP_SECURE) === "true",
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
    });
    return transporter;
};

const sendEmail = async (alert, text) => {
    await getTransporter().sendMail({
        from: process.env.MAIL_FROM || process.env.SMTP_USER,
        to: list(process.env.ALERT_EMAIL_TO).join(","),
        subject: `[${alert.level.toUpperCase()}] ${alert.primaryLabel} detected - ${alert.cameraName || "Madukkarai"}`,
        text
    });
    return `to ${list(process.env.ALERT_EMAIL_TO).length} recipient(s)`;
};

const twilioSend = async (from, to, body) => {
    const sid = process.env.TWILIO_ACCOUNT_SID;
    await axios.post(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
        new URLSearchParams({ From: from, To: to, Body: body }).toString(),
        {
            auth: { username: sid, password: process.env.TWILIO_AUTH_TOKEN },
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            timeout: 15000
        }
    );
};

const sendToAll = async (numbers, from, text, prefix = "") => {
    const results = await Promise.allSettled(numbers.map((n) => twilioSend(prefix + from.replace(/^whatsapp:/, ""), prefix + n, text)));
    const failed = results.filter((r) => r.status === "rejected");
    if (failed.length === results.length) {
        const e = failed[0].reason;
        throw new Error(e.response?.data?.message || e.message);
    }
    return `${results.length - failed.length}/${results.length} delivered to provider`;
};

/**
 * Send notifications for a saved alert and record the outcome on it.
 * Never throws: a notification failure must not lose the alert.
 */
export const notifyAlert = async (alert) => {
    const cfg = channelStatus();
    const enabled = ["email", "sms", "whatsapp"].filter((c) => cfg[c]);
    const results = [];

    const record = async () => {
        if (results.length) {
            await Alert.updateOne({ _id: alert._id }, { $push: { notifications: { $each: results } } });
        }
        return results;
    };

    if (enabled.length === 0) return results;

    if (levelRank(alert.level) < levelRank(cfg.minLevel)) {
        enabled.forEach((channel) => results.push({ channel, status: "skipped", detail: `below ${cfg.minLevel} level` }));
        return record();
    }

    if (cfg.cooldownMinutes > 0) {
        const recent = await Alert.findOne({
            _id: { $ne: alert._id },
            primaryThreat: alert.primaryThreat,
            camera: alert.camera ?? null,
            createdAt: { $gte: new Date(Date.now() - cfg.cooldownMinutes * 60000) },
            "notifications.status": "sent"
        }).lean();

        if (recent) {
            enabled.forEach((channel) => results.push({ channel, status: "skipped", detail: `cooldown (${cfg.cooldownMinutes} min)` }));
            return record();
        }
    }

    const text = formatMessage(alert);
    const senders = {
        email: () => sendEmail(alert, text),
        sms: () => sendToAll(list(process.env.ALERT_SMS_TO), process.env.TWILIO_SMS_FROM, text),
        whatsapp: () => sendToAll(list(process.env.ALERT_WHATSAPP_TO), process.env.TWILIO_WHATSAPP_FROM, text, "whatsapp:")
    };

    await Promise.all(enabled.map(async (channel) => {
        try {
            results.push({ channel, status: "sent", detail: await senders[channel]() });
        } catch (error) {
            console.error(`Alert ${channel} notification failed:`, error.message);
            results.push({ channel, status: "failed", detail: String(error.message).slice(0, 200) });
        }
    }));

    return record();
};
