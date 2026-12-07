import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Camera as CameraIcon, Crosshair, Layers, Radar, ShieldAlert, Plane } from "lucide-react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { StatusBadge } from "@/components/ui-kit/StatusBadge";
import { Button } from "@/components/ui/button";
import {
  alertApi,
  analyticsApi,
  cameraApi,
  missionApi,
  streamApi,
  MISSIONS_CHANGED,
  SOURCE_LABEL,
  type Analytics,
  type Camera,
  type LatLng,
  type Mission,
  type StreamFeed,
  type ThreatAlert,
} from "@/api/threat";
import { ThreatMap } from "@/components/threat/ThreatMap";
import { LevelBadge } from "@/components/threat/LevelBadge";
import { ALERTS_CHANGED } from "@/components/threat/AlertWatcher";
import { countsText, timeAgo } from "@/lib/threat-ui";
import { SOURCE_ICON, fmtDate, fmtDuration } from "@/lib/mission-ui";
import { useAppStore } from "@/store/useAppStore";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Mission Dashboard | Madukkarai Animal Threat Watch" },
      {
        name: "description",
        content: "Drone feed, system status, missions and animal alerts around Madukkarai.",
      },
    ],
  }),
  component: Dashboard,
});

interface Feeds {
  mediamtx: "online" | "offline";
  feeds: StreamFeed[];
  droneUrl: string;
}

function Dashboard() {
  const backendStatus = useAppStore((s) => s.backendStatus);
  const health = useAppStore((s) => s.health);
  const [stats, setStats] = useState<Analytics | null>(null);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [recent, setRecent] = useState<ThreatAlert[]>([]);
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [center, setCenter] = useState<LatLng | null>(null);
  const [feeds, setFeeds] = useState<Feeds | null>(null);

  const load = useCallback(async () => {
    const [a, m, r, c, f] = await Promise.allSettled([
      analyticsApi.get({ range: "30d" }),
      missionApi.list({ limit: 5 }),
      alertApi.list({ since: new Date(Date.now() - 30 * 86400000).toISOString(), limit: 100 }),
      cameraApi.list(),
      streamApi.feeds(),
    ]);
    if (a.status === "fulfilled") setStats(a.value.data);
    if (m.status === "fulfilled") setMissions(m.value.data.missions);
    if (r.status === "fulfilled") setRecent(r.value.data.alerts);
    if (f.status === "fulfilled") setFeeds(f.value.data);
    else setFeeds(null);
    if (c.status === "fulfilled") {
      setCameras(c.value.data.cameras);
      setCenter((p) => p ?? c.value.data.cameras[0]?.location ?? c.value.data.mapCenter);
    } else {
      setCenter((p) => p ?? { lat: 10.9037, lng: 76.9618 });
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(load, 15000);
    window.addEventListener(ALERTS_CHANGED, load);
    window.addEventListener(MISSIONS_CHANGED, load);
    return () => {
      clearInterval(id);
      window.removeEventListener(ALERTS_CHANGED, load);
      window.removeEventListener(MISSIONS_CHANGED, load);
    };
  }, [load]);

  const online = backendStatus === "online";
  const t = stats?.totals;
  const droneReady = feeds?.feeds.some((f) => f.ready);
  const camera = !online
    ? { value: "Offline", sub: "backend unreachable" }
    : !feeds || feeds.mediamtx === "offline"
      ? { value: "No server", sub: "video server (MediaMTX) not running" }
      : droneReady
        ? { value: "Live", sub: "drone video arriving" }
        : {
            value: "Standby",
            sub: feeds.droneUrl ? "drone not sending video" : "drone address not set",
          };
  const liveMission = missions.find((m) => m.status === "active");

  const chart = (stats?.perDay ?? []).slice(-30).map((d) => ({
    day: d.date.slice(5),
    Missions: d.missions,
    Alerts: d.alerts,
  }));

  const systems: [string, boolean, string][] = [
    ["Backend server", online, online ? "online" : "unreachable"],
    ["Database", online && health?.database === "connected", health?.database ?? "unknown"],
    [
      "AI service",
      online && health?.ai?.status === "online",
      health?.ai?.status === "online"
        ? `${health.ai.yoloe ? "YOLOE" : "standard"} · ${health.ai.model ?? "model"}`
        : "offline",
    ],
    [
      "Video server",
      feeds?.mediamtx === "online",
      feeds?.mediamtx === "online"
        ? `${feeds.feeds.filter((f) => f.ready).length} feed(s) live`
        : "offline",
    ],
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title="Mission Dashboard"
        description="Madukkarai animal threat watch — drone feed, system status, missions and alerts."
        actions={
          <>
            <StatusBadge
              tone={online ? "online" : "critical"}
              label={online ? "Backend online" : "Backend offline"}
              pulse={online}
            />
            <Button asChild className="rounded-xl">
              <Link to="/webcam">Launch live feed</Link>
            </Button>
          </>
        }
      />

      <Panel title="Overview" subtitle="Drone feed and mission activity over the last 30 days">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <OverviewTile label="Camera" icon={CameraIcon} value={camera.value} sub={camera.sub} />
          <OverviewTile
            label="Missions · 30D"
            icon={Radar}
            value={t ? String(t.missions) : "—"}
            sub={
              liveMission
                ? "1 running now"
                : t?.missions
                  ? `${t.frames} frames scanned`
                  : "no missions yet"
            }
          />
          <OverviewTile
            label="Objects · 30D"
            icon={Layers}
            value={t ? String(t.detections) : "—"}
            sub={stats?.objects.length ? `top: ${stats.objects[0].name}` : "nothing found yet"}
          />
          <OverviewTile
            label="Alerts · 30D"
            icon={ShieldAlert}
            value={t ? String(t.alerts) : "—"}
            sub={
              t
                ? t.activeAlerts
                  ? `${t.activeAlerts} need acknowledgement`
                  : "none active — all clear"
                : ""
            }
            danger={Boolean(t?.activeAlerts)}
          />
          <OverviewTile
            label="Sightings · 30D"
            icon={Crosshair}
            value={t ? String(t.sightings) : "—"}
            sub={t ? `${t.threatFrames} frames with a threat` : ""}
          />
        </div>
      </Panel>

      <Panel
        title="System status"
        subtitle="What the drone operator depends on"
        actions={
          <StatusBadge
            tone={systems.every((s) => s[1]) ? "online" : "warning"}
            label={systems.every((s) => s[1]) ? "All systems go" : "Check"}
          />
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {systems.map(([name, ok, detail]) => (
            <div
              key={name}
              className="flex items-center gap-3 rounded-xl border border-border/60 bg-background/40 p-3"
            >
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${ok ? "bg-success pulse-dot" : "bg-destructive"}`}
              />
              <div className="min-w-0">
                <p className="text-sm font-medium">{name}</p>
                <p className="truncate text-xs text-muted-foreground">{detail}</p>
              </div>
            </div>
          ))}
        </div>
        {!systems[3][1] && online && (
          <p className="mt-3 text-xs text-muted-foreground">
            Drone video needs the MediaMTX video server — see README, “Drone video”.
          </p>
        )}
      </Panel>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[2fr_1fr]">
        <Panel title="Mission activity" subtitle="Missions and alerts per day · last 30 days">
          {chart.length ? (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chart}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={32} />
                  <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.4 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar
                    dataKey="Missions"
                    fill="var(--chart-2)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  />
                  <Line dataKey="Alerts" stroke="var(--chart-1)" strokeWidth={2} dot={{ r: 4 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="grid h-72 place-items-center text-center text-sm text-muted-foreground">
              <div>
                <Radar className="mx-auto mb-2 h-8 w-8 opacity-50" />
                No missions or detections yet.{" "}
                <Link to="/webcam" className="text-primary underline">
                  Run one
                </Link>
                .
              </div>
            </div>
          )}
        </Panel>

        <Panel
          title="Recent activity"
          subtitle="Latest alerts"
          actions={
            <Link to="/alerts" search={{ tab: "log" }} className="text-xs text-primary underline">
              Alert log
            </Link>
          }
        >
          <ul className="space-y-2 text-sm">
            {recent.slice(0, 7).map((a) => (
              <li key={a.id}>
                <Link
                  to={a.missionId ? "/history/$missionId" : "/alerts"}
                  params={a.missionId ? { missionId: a.missionId } : undefined}
                  search={a.missionId ? undefined : { tab: "log" }}
                  className="flex items-center gap-2 rounded-xl border border-border/60 px-3 py-2 hover:bg-muted/30"
                >
                  <LevelBadge level={a.level} />
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-medium">{countsText(a.counts)}</span>
                    <span className="text-muted-foreground"> · {a.cameraName || "no camera"}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {timeAgo(a.createdAt)}
                  </span>
                </Link>
              </li>
            ))}
            {!recent.length && (
              <li className="py-10 text-center text-muted-foreground">
                No alerts in the last 30 days. 🌿
              </li>
            )}
          </ul>
        </Panel>
      </div>

      <Panel
        title="Threat map"
        subtitle="Cameras and alerts · last 30 days"
        bodyClassName="p-2 sm:p-3"
      >
        {center && (
          <ThreatMap
            center={center}
            cameras={cameras}
            alerts={recent.filter((a) => a.location)}
            height={360}
          />
        )}
      </Panel>

      <Panel
        title="Recent operations"
        subtitle="Last 5 missions"
        actions={
          <Link to="/history" className="text-xs text-primary underline">
            Mission Report
          </Link>
        }
      >
        {missions.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                <tr>
                  <th className="px-2 py-2 text-left font-medium">Mission</th>
                  <th className="px-2 py-2 text-left font-medium">Source</th>
                  <th className="px-2 py-2 text-left font-medium">Started</th>
                  <th className="px-2 py-2 text-left font-medium">Duration</th>
                  <th className="px-2 py-2 text-left font-medium">Alerts</th>
                </tr>
              </thead>
              <tbody>
                {missions.map((m) => {
                  const Icon = SOURCE_ICON[m.source] ?? Plane;
                  return (
                    <tr key={m.id} className="border-t border-border/40">
                      <td className="max-w-72 truncate px-2 py-2">
                        <Link
                          to="/history/$missionId"
                          params={{ missionId: m.id }}
                          className="font-medium hover:underline"
                        >
                          {m.name}
                        </Link>
                      </td>
                      <td className="px-2 py-2">
                        <span className="inline-flex items-center gap-1.5">
                          <Icon className="h-3.5 w-3.5 text-muted-foreground" />{" "}
                          {SOURCE_LABEL[m.source]}
                          {m.status === "active" && (
                            <span className="rounded-full bg-destructive/10 px-1.5 text-[10px] font-bold text-destructive uppercase">
                              live
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap">{fmtDate(m.startedAt)}</td>
                      <td className="px-2 py-2 font-mono text-xs">{fmtDuration(m)}</td>
                      <td className="px-2 py-2">
                        {m.alertCount ? (
                          <span className="inline-flex items-center gap-2">
                            {m.topLevel && <LevelBadge level={m.topLevel} />} {m.alertCount}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">none</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-muted-foreground">No missions saved yet.</p>
        )}
      </Panel>
    </div>
  );
}

function OverviewTile({
  label,
  icon: Icon,
  value,
  sub,
  danger,
}: {
  label: string;
  icon: typeof Radar;
  value: string;
  sub?: string;
  danger?: boolean;
}) {
  return (
    <div className="rounded-xl border border-border/60 bg-background/40 p-4">
      <div className="flex items-center justify-between text-muted-foreground">
        <p className="text-[10px] tracking-[0.16em] uppercase">{label}</p>
        <Icon className="h-4 w-4" />
      </div>
      <p
        className={`mt-2 truncate font-mono text-2xl font-semibold ${danger ? "text-destructive" : ""}`}
      >
        {value}
      </p>
      {sub && <p className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}
