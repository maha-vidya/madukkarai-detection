import { Film, Image as ImageIcon, Plane, Webcam } from "lucide-react";
import type { Mission } from "@/api/threat";

export const SOURCE_ICON = { drone: Plane, webcam: Webcam, video: Film, image: ImageIcon };

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export const fmtDuration = (m: Mission) => {
  const end = m.endedAt ?? m.lastFrameAt;
  if (!end) return m.status === "active" ? "running" : "—";
  const s = Math.max(
    0,
    Math.round((new Date(end).getTime() - new Date(m.startedAt).getTime()) / 1000),
  );
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
};
