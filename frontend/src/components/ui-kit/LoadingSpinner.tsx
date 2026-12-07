import { cn } from "@/lib/utils";

export function LoadingSpinner({ className, label }: { className?: string; label?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <span className="relative flex h-6 w-6">
        <span className="absolute inset-0 rounded-full border-2 border-primary/25" />
        <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-accent border-r-primary" />
      </span>
      {label ? <span className="text-sm text-muted-foreground">{label}</span> : null}
    </div>
  );
}

export function SkeletonBlock({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-muted/50", className)} />;
}
