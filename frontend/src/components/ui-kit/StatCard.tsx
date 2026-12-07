import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

function useAnimatedNumber(value: number, duration = 1100) {
  const [display, setDisplay] = useState(0);
  const raf = useRef<number | null>(null);
  useEffect(() => {
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(value * eased);
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [value, duration]);
  return display;
}

export function StatCard({
  label,
  value,
  suffix,
  prefix,
  decimals = 0,
  icon: Icon,
  hint,
  trend,
  progress,
  index = 0,
  raw,
}: {
  label: string;
  value?: number;
  suffix?: string;
  prefix?: string;
  decimals?: number;
  icon: LucideIcon;
  hint?: string;
  trend?: string;
  progress?: number;
  index?: number;
  raw?: string;
}) {
  const animated = useAnimatedNumber(value ?? 0);

  return (
    <motion.article
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: index * 0.05, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -3 }}
      className="glass-panel group relative overflow-hidden rounded-2xl p-3.5 sm:p-5"
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-primary/40" />
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 sm:gap-3">
        <div className="min-w-0">
          <p className="line-clamp-2 min-h-[2.3em] text-[11px] leading-tight font-bold tracking-[0.08em] text-foreground/70 uppercase sm:text-xs sm:tracking-[0.1em]">
            {label}
          </p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums sm:mt-2 sm:text-2xl">
            {raw ?? (
              <>
                {prefix}
                {animated.toLocaleString(undefined, {
                  minimumFractionDigits: decimals,
                  maximumFractionDigits: decimals,
                })}
                <span className="ml-1 text-sm font-bold text-muted-foreground">{suffix}</span>
              </>
            )}
          </p>
        </div>
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-primary/25 bg-primary/10 text-primary sm:h-10 sm:w-10">
          <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
        </span>
      </div>

      {typeof progress === "number" ? (
        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-muted/60">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${Math.min(100, progress)}%` }}
            transition={{ duration: 0.9, delay: 0.15 + index * 0.05 }}
            className="h-full rounded-full"
            style={{ background: "var(--gradient-primary)" }}
          />
        </div>
      ) : null}

      {(hint || trend) && (
        <div className="mt-2 flex items-center gap-2 text-[11px] font-semibold sm:mt-3 sm:text-xs">
          {trend ? (
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 font-mono font-bold",
                trend.startsWith("-")
                  ? "border-destructive/30 bg-destructive/10 text-destructive"
                  : "border-success/30 bg-success/10 text-success",
              )}
            >
              {trend}
            </span>
          ) : null}
          {hint ? <span className="truncate text-muted-foreground">{hint}</span> : null}
        </div>
      )}
    </motion.article>
  );
}
