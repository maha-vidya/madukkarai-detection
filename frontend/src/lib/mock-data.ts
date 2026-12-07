import type { Detection } from "@/lib/api";

export const DRONE_CLASSES = [
  { name: "quadcopter", color: "#3B82F6" },
  { name: "fixed-wing", color: "#06B6D4" },
  { name: "helicopter", color: "#22C55E" },
  { name: "bird", color: "#EAB308" },
  { name: "airplane", color: "#A855F7" },
  { name: "unknown", color: "#EF4444" },
];

let seed = 42;
function rand() {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
}

export function makeDetection(index = 0): Detection {
  const cls = DRONE_CLASSES[Math.floor(rand() * DRONE_CLASSES.length)];
  const x = Math.round(rand() * 900);
  const y = Math.round(rand() * 500);
  const secs = (index * 137 + 3600) % 86400;
  const hh = String(Math.floor(secs / 3600)).padStart(2, "0");
  const mm = String(Math.floor((secs % 3600) / 60)).padStart(2, "0");
  const ss = String(secs % 60).padStart(2, "0");
  return {
    id: `det-${index}-${Math.round(rand() * 1e6)}`,
    className: cls.name,
    confidence: Number((0.55 + rand() * 0.44).toFixed(3)),
    time: `${hh}:${mm}:${ss}`,
    bbox: [x, y, x + 60 + Math.round(rand() * 180), y + 40 + Math.round(rand() * 120)],
    color: cls.color,
  };
}

export const seedDetections: Detection[] = Array.from({ length: 8 }, (_, i) => makeDetection(i));

export const detectionOverTime = Array.from({ length: 24 }, (_, i) => ({
  label: `${String(i).padStart(2, "0")}:00`,
  detections: Math.round(30 + Math.sin(i / 2.2) * 22 + rand() * 18),
  alerts: Math.round(4 + rand() * 12),
}));

export const objectDistribution = DRONE_CLASSES.map((c, i) => ({
  name: c.name,
  value: [412, 288, 141, 96, 74, 39][i],
  color: c.color,
}));

export const confidenceHistogram = [
  { bucket: "0.5–0.6", count: 42 },
  { bucket: "0.6–0.7", count: 88 },
  { bucket: "0.7–0.8", count: 164 },
  { bucket: "0.8–0.9", count: 231 },
  { bucket: "0.9–1.0", count: 176 },
];

export const fpsSeries = Array.from({ length: 30 }, (_, i) => ({
  label: `${i}s`,
  fps: Number((44 + Math.sin(i / 3) * 6 + rand() * 4).toFixed(1)),
  inference: Number((16 + Math.cos(i / 4) * 3 + rand() * 2).toFixed(1)),
}));

export const accuracyTrend = Array.from({ length: 12 }, (_, i) => ({
  label: `W${i + 1}`,
  accuracy: Number((88 + Math.sin(i / 2) * 3 + rand() * 2).toFixed(1)),
  recall: Number((84 + Math.cos(i / 2.5) * 3 + rand() * 2).toFixed(1)),
}));

export const heatmapCells = Array.from({ length: 96 }, (_, i) => ({
  id: i,
  value: Number(rand().toFixed(2)),
}));

export interface HistoryRecord {
  id: string;
  date: string;
  time: string;
  source: string;
  count: number;
  classes: string[];
  confidence: number;
}

export const historyRecords: HistoryRecord[] = Array.from({ length: 46 }, (_, i) => {
  const c = DRONE_CLASSES[i % DRONE_CLASSES.length];
  const c2 = DRONE_CLASSES[(i + 2) % DRONE_CLASSES.length];
  return {
    id: `REC-${(1200 + i).toString()}`,
    date: `2026-07-${String(((i % 28) + 1)).padStart(2, "0")}`,
    time: `${String(6 + (i % 16)).padStart(2, "0")}:${String((i * 7) % 60).padStart(2, "0")}`,
    source: ["Webcam", "Image", "Video", "Drone Feed"][i % 4],
    count: 1 + (i % 9),
    classes: [c.name, c2.name],
    confidence: Number((0.62 + ((i * 13) % 35) / 100).toFixed(2)),
  };
});

export const eventLog = [
  { time: "04:51:22", level: "critical", text: "Target lock acquired — quadcopter #A7" },
  { time: "04:50:07", level: "info", text: "Waypoint 4 reached, altitude 320 m" },
  { time: "04:48:55", level: "warning", text: "Signal strength dropped to 62%" },
  { time: "04:47:31", level: "info", text: "Thermal overlay enabled" },
  { time: "04:45:12", level: "success", text: "Mission uplink established" },
  { time: "04:44:02", level: "info", text: "Sector sweep started — grid 12B" },
];