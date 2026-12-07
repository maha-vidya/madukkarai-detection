import type { ThreatLevel } from "@/api/threat";

export const LEVELS: ThreatLevel[] = ["critical", "high", "medium", "low"];

/** Hex colours (used on canvas and map markers as well as in CSS). */
export const LEVEL_COLOR: Record<ThreatLevel, string> = {
  critical: "#dc2626",
  high: "#ea580c",
  medium: "#ca8a04",
  low: "#2563eb",
};

/** Not a threat (look-alike or extra search word). */
export const NEUTRAL_COLOR = "#64748b";

export const LEVEL_LABEL: Record<ThreatLevel, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

export const levelBadgeClass = (level: ThreatLevel) =>
  ({
    critical: "border-red-500/40 bg-red-500/10 text-red-600",
    high: "border-orange-500/40 bg-orange-500/10 text-orange-600",
    medium: "border-yellow-500/40 bg-yellow-500/10 text-yellow-700",
    low: "border-blue-500/40 bg-blue-500/10 text-blue-600",
  })[level];

export const countsText = (counts: Record<string, number>) =>
  Object.entries(counts)
    .map(([k, n]) => `${n} ${k.replace(/_/g, " ")}`)
    .join(", ");

export const timeAgo = (iso: string) => {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${Math.max(s, 0)}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};
