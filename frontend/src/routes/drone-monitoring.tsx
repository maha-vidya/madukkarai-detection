import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Crosshair, Gauge, MapPin, Move3d, Navigation, Signal } from "lucide-react";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { StatusBadge } from "@/components/ui-kit/StatusBadge";
import { eventLog, seedDetections } from "@/lib/mock-data";
import { useAppStore } from "@/store/useAppStore";

export const Route = createFileRoute("/drone-monitoring")({
  head: () => ({
    meta: [
      { title: "Live Drone Monitoring | ASTROX AI" },
      {
        name: "description",
        content:
          "Mission-grade live drone monitoring: target lock, telemetry, coordinates, altitude, heading and event timeline.",
      },
      { property: "og:title", content: "Live Drone Monitoring | ASTROX AI" },
      {
        property: "og:description",
        content: "Target tracking, drone telemetry and mission event timeline.",
      },
    ],
  }),
  component: DroneMonitoringPage,
});

const telemetryFields = [
  { label: "Coordinates", icon: MapPin },
  { label: "Altitude", icon: Move3d },
  { label: "Speed", icon: Gauge },
  { label: "Heading", icon: Navigation },
  { label: "Signal", icon: Signal },
  { label: "Mission", icon: Crosshair },
];

function DroneMonitoringPage() {
  const backendStatus = useAppStore((s) => s.backendStatus);
  const connected = backendStatus === "online";
  const dash = "--";

  return (
    <div className="space-y-4">
      <PageHeader
        title="Live Drone Monitoring"
        description="Airborne platform telemetry with autonomous target tracking."
        actions={
          <>
            <StatusBadge
              tone={connected ? "critical" : "idle"}
              label={connected ? "Target lock" : "No target lock"}
              pulse={connected}
            />
            <StatusBadge
              tone={connected ? "online" : "idle"}
              label="Uplink"
              value={connected ? "Nominal" : "No signal"}
            />
            {!connected ? <StatusBadge tone="warning" label="Simulated data" /> : null}
          </>
        }
      />

      <div className="grid gap-3 xl:grid-cols-[2fr_1fr]">
        <Panel
          title="Drone camera"
          subtitle={
            connected
              ? "UAV-07 gimbal feed · thermal overlay"
              : "No session connected · simulated preview"
          }
        >
          <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-border/70 bg-background/60">
            <div className="grid-backdrop absolute inset-0" />
            <div
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  "linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)",
                backgroundSize: "40px 40px",
              }}
            />
            <motion.div
              animate={{ x: [0, 26, -12, 0], y: [0, -18, 14, 0] }}
              transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
              className="absolute top-1/3 left-1/2 h-28 w-40 -translate-x-1/2 rounded-xl border-2 border-destructive"
            >
              <span className="absolute -top-6 left-0 rounded bg-destructive px-2 py-0.5 font-mono text-[10px] text-destructive-foreground">
                {connected ? "LOCKED · quadcopter 0.94" : "SIMULATED · NO LOCK"}
              </span>
            </motion.div>
            <div className="absolute inset-0 grid place-items-center">
              <Crosshair className="h-16 w-16 text-accent/40" />
            </div>
            <div className="absolute top-3 left-3 flex flex-wrap gap-2">
              <StatusBadge
                tone={connected ? "online" : "idle"}
                label="FPS"
                value={connected ? "44.1" : dash}
              />
              <StatusBadge
                tone={connected ? "info" : "idle"}
                label="Zoom"
                value={connected ? "4.5x" : dash}
              />
              {!connected ? <StatusBadge tone="warning" label="No signal" /> : null}
            </div>
          </div>
        </Panel>

        <div className="space-y-3">
          <Panel title="Mini map" subtitle="Grid 12B · placeholder" delay={0.08}>
            <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-border/70 bg-background/40">
              <div
                className="absolute inset-0 opacity-30"
                style={{
                  backgroundImage:
                    "linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)",
                  backgroundSize: "28px 28px",
                }}
              />
              <motion.span
                animate={{ rotate: 360 }}
                transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
                className="absolute top-1/2 left-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{
                  background:
                    "conic-gradient(from 0deg, transparent 0deg, oklch(0.75 0.14 200 / 35%) 60deg, transparent 90deg)",
                }}
              />
              <span className="absolute top-1/2 left-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent pulse-dot" />
              <span className="absolute top-1/3 left-2/3 h-2 w-2 rounded-full bg-destructive" />
            </div>
          </Panel>

          <Panel
            title="Telemetry"
            subtitle={connected ? undefined : "No telemetry feed connected"}
            delay={0.14}
          >
            <dl className="grid grid-cols-2 gap-3">
              {telemetryFields.map((t) => (
                <div
                  key={t.label}
                  className="rounded-2xl border border-border/60 bg-background/30 p-3"
                >
                  <dt className="flex items-center gap-1.5 text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                    <t.icon className="h-3 w-3" /> {t.label}
                  </dt>
                  <dd className="mt-1 font-mono text-xs text-muted-foreground">{dash}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
              Coordinates / GPS: -- · awaiting live telemetry feed
            </p>
          </Panel>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Detection timeline" delay={0.18}>
          <ol className="relative space-y-4 border-l border-border/70 pl-5">
            {seedDetections.slice(0, 6).map((d) => (
              <li key={d.id} className="relative">
                <span
                  className="absolute top-1.5 -left-[23px] h-2.5 w-2.5 rounded-full"
                  style={{ background: d.color }}
                />
                <p className="text-sm font-medium">{d.className}</p>
                <p className="font-mono text-[11px] text-muted-foreground">
                  {d.time} · {(d.confidence * 100).toFixed(1)}%
                </p>
              </li>
            ))}
          </ol>
        </Panel>

        <Panel title="Event log" delay={0.22}>
          <ul className="space-y-3 font-mono text-xs">
            {eventLog.map((e) => (
              <li key={e.time} className="flex gap-3">
                <span className="text-muted-foreground">{e.time}</span>
                <span
                  className={
                    e.level === "critical"
                      ? "text-destructive"
                      : e.level === "warning"
                        ? "text-warning"
                        : e.level === "success"
                          ? "text-success"
                          : "text-foreground"
                  }
                >
                  {e.text}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
