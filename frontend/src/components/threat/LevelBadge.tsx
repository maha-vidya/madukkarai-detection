import type { ThreatLevel } from "@/api/threat";
import { LEVEL_LABEL, levelBadgeClass } from "@/lib/threat-ui";
import { cn } from "@/lib/utils";

export function LevelBadge({ level, className }: { level: ThreatLevel; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase",
        levelBadgeClass(level),
        className,
      )}
    >
      {LEVEL_LABEL[level]}
    </span>
  );
}
