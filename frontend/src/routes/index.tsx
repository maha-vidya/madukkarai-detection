import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  Camera,
  Cpu,
  Crosshair,
  Gauge,
  HardDrive,
  Layers,
  MemoryStick,
  Radar,
  Target,
  Timer,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { StatCard } from "@/components/ui-kit/StatCard";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { StatusBadge } from "@/components/ui-kit/StatusBadge";
import { Button } from "@/components/ui/button";
import { detectionOverTime, eventLog, seedDetections } from "@/lib/mock-data";
import { useAppStore } from "@/store/useAppStore";
import { useEffect, useState } from "react";
import { getDashboardStats } from "@/api/dashboard";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Mission Dashboard | ASTROX AI Drone Detection" },
      {
        name: "description",
        content:
          "Live YOLO11 drone detection overview: throughput, GPU load, inference latency and recent aerial threat events.",
      },
      { property: "og:title", content: "Mission Dashboard | ASTROX AI Drone Detection" },
      {
        property: "og:description",
        content: "Live YOLO11 detection metrics, GPU telemetry and aerial threat events.",
      },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const backendStatus = useAppStore((s) => s.backendStatus);
  const backendTelemetry = useAppStore((s) => s.backendTelemetry);
  const cameraStatus = useAppStore((s) => s.cameraStatus);
  const detections = useAppStore((s) => s.detections);
  const online = backendStatus === "online";
  const dash = "--";
  const noData = online ? undefined : "no data — backend offline";
  const [dashboardStats, setDashboardStats] = useState({
    backend: "--",
    database: "--",
    model: "--",
    todayDetections: 0,
    totalDetections: 0,
  });
  useEffect(() => {

      async function loadDashboard(){

          try{

              const res = await getDashboardStats();

              setDashboardStats(res.data);

          }catch(error){

              console.error(error);

          }

      }

      loadDashboard();

  },[]);
  const stats = [
    {
      label: "Total Detections",
      raw: online ? undefined : dash,
      value: dashboardStats.totalDetections,
      icon: Target,
      hint: noData ?? "this session",
    },
    {
      label: "Today's Detections",
      raw: online ? undefined : dash,
      value: dashboardStats.totalDetections,
      icon: Crosshair,
      hint: noData ?? "today",
    },
    {
      label: "Active Camera",
      raw: cameraStatus === "streaming" ? "Streaming" : dash,
      icon: Camera,
      hint: cameraStatus === "streaming" ? "local capture device" : "camera idle",
    },
    {
      label: "Objects Detected",
      raw: online ? undefined : dash,
      value: detections.length,
      icon: Layers,
      hint: noData ?? "last 24h",
    },
    {
      label: "Average Confidence",
      raw: dash,
      icon: Activity,
      hint: noData ?? "awaiting inference",
    },
    {
      label: "Current FPS",
      raw: backendTelemetry.fps != null ? backendTelemetry.fps.toFixed(1) : dash,
      icon: Gauge,
      hint: noData ?? "pipeline",
    },
    {
      label: "Model Version",
      raw: dashboardStats.model,
      icon: Radar,
      hint: backendTelemetry.device ?? "not reported",
    },
    { label: "Inference Time", raw: dash, icon: Timer, hint: noData ?? "awaiting inference" },
    {
      label: "GPU Usage",
      raw: backendTelemetry.gpuUsage != null ? `${backendTelemetry.gpuUsage}%` : dash,
      icon: Zap,
      hint: noData ?? "reported by backend",
    },
    { label: "CPU Usage", raw: dash, icon: Cpu, hint: noData ?? "not reported" },
    { label: "Memory Usage", raw: dash, icon: MemoryStick, hint: noData ?? "not reported" },
    { label: "Storage", raw: dash, icon: HardDrive, hint: noData ?? "not reported" },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Mission Dashboard"
        description="Real-time aerial threat detection telemetry — YOLO11 inference pipeline."
        actions={
          <>
            <StatusBadge
              tone={online ? "online" : backendStatus === "connecting" ? "warning" : "critical"}
              label={
                online
                  ? "System nominal"
                  : backendStatus === "connecting"
                    ? "Connecting"
                    : "Backend offline"
              }
              pulse={backendStatus !== "offline"}
            />
            <Button asChild className="rounded-xl">
              <Link to="/webcam">Launch live feed</Link>
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3 xl:grid-cols-4">
        {stats.map((s, i) => (
          <StatCard key={s.label} index={i} {...s} />
        ))}
      </div>

      <div className="grid gap-3 xl:grid-cols-[2fr_1fr]">
        <Panel
          title="Detection throughput — last 24 hours"
          subtitle="Historical sample data · not live"
          delay={0.1}
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={detectionOverTime}>
                <defs>
                  <linearGradient id="gDet" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.6} />
                    <stop offset="100%" stopColor="#3B82F6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gAlert" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#06B6D4" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#06B6D4" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis stroke="var(--muted-foreground)" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="detections"
                  stroke="#3B82F6"
                  fill="url(#gDet)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="alerts"
                  stroke="#06B6D4"
                  fill="url(#gAlert)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Event log" subtitle="Sample records · not live" delay={0.18}>
          <ul className="space-y-3">
            {eventLog.map((e) => (
              <li key={e.time} className="flex gap-3">
                <span className="font-mono text-[11px] text-muted-foreground">{e.time}</span>
                <span className="flex-1 text-sm">{e.text}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel title="Latest detections" subtitle="Sample records · not live" delay={0.24}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {seedDetections.slice(0, 8).map((d) => (
            <div
              key={d.id}
              className="rounded-2xl border border-border/60 bg-background/30 p-4 transition-transform hover:-translate-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{d.className}</span>
                <span className="h-3 w-3 rounded-full" style={{ background: d.color }} />
              </div>
              <p className="mt-2 font-mono text-xl">{(d.confidence * 100).toFixed(1)}%</p>
              <p className="mt-1 font-mono text-[11px] text-muted-foreground">{d.time}</p>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
