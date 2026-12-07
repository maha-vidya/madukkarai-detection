import type { ThreatLevel } from "@/api/threat";

const ORDER: ThreatLevel[] = ["low", "medium", "high", "critical"];
export const levelRank = (l: ThreatLevel) => ORDER.indexOf(l);
