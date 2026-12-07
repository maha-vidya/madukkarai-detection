import { cn } from "@/lib/utils";

type Tone = "online" | "warning" | "critical" | "idle" | "info";

const tones: Record<Tone, string> = {
  online: "text-success border-success/30 bg-success/10",
  warning: "text-warning border-warning/30 bg-warning/10",
  critical: "text-destructive border-destructive/30 bg-destructive/10",
  idle: "text-foreground/70 border-border bg-muted/60",
  info: "text-accent border-accent/30 bg-accent/10",
};

export function StatusBadge({
  tone = "online",
  label,
  value,
  pulse,
  className,
}: {
  tone?: Tone;
  label: string;
  value?: string;
  pulse?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold tracking-wide uppercase",
        tones[tone],
        className,
      )}
    >
      <span
        className={cn("h-1.5 w-1.5 rounded-full bg-current", pulse && "pulse-dot")}
        aria-hidden
      />
      <span className="whitespace-nowrap">{label}</span>
      {value ? (
        <span className="font-mono font-bold text-foreground normal-case">{value}</span>
      ) : null}
    </span>
  );
}
