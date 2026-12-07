import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  BellRing,
  Camera as CameraIcon,
  CalendarClock,
  ScanSearch,
  Siren,
  Video,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { StatCard } from "@/components/ui-kit/StatCard";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { Button } from "@/components/ui/button";
import {
  alertApi,
  cameraApi,
  type AlertStats,
  type Camera,
  type LatLng,
  type ThreatAlert,
} from "@/api/threat";
import { ThreatMap } from "@/components/threat/ThreatMap";
import { LevelBadge } from "@/components/threat/LevelBadge";
import { ALERTS_CHANGED } from "@/components/threat/AlertWatcher";
import { countsText, timeAgo } from "@/lib/threat-ui";
import { useAppStore } from "@/store/useAppStore";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard | Madukkarai Animal Threat Watch" },
      {
        name: "description",
        content: "Live overview of elephant, big-cat, gaur and wild-boar alerts around Madukkarai.",
      },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const backendStatus = useAppStore((s) => s.backendStatus);
  const [stats, setStats] = useState<AlertStats | null>(null);
  const [recent, setRecent] = useState<ThreatAlert[]>([]);
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [center, setCenter] = useState<LatLng | null>(null);

  const load = useCallback(async () => {
    const [s, r, c] = await Promise.allSettled([
      alertApi.stats(),
      alertApi.list({ since: new Date(Date.now() - 7 * 86400000).toISOString(), limit: 100 }),
      cameraApi.list(),
    ]);
    if (s.status === "fulfilled") setStats(s.value.data);
    if (r.status === "fulfilled") setRecent(r.value.data.alerts);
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
    return () => {
      clearInterval(id);
      window.removeEventListener(ALERTS_CHANGED, load);
    };
  }, [load]);

  const chart = Object.entries(stats?.last7DaysByAnimal ?? {}).map(([animal, count]) => ({
    animal: animal.replace(/_/g, " "),
    count,
  }));
  const noData = backendStatus === "online" ? undefined : "backend offline";

  return (
    <div className="space-y-4">
      <PageHeader
        title="Madukkarai Animal Threat Watch"
        description="Elephant, tiger, leopard, gaur and wild-boar alerts near the railway and villages."
        actions={
          <>
            <Button asChild className="rounded-xl">
              <Link to="/detect">
                <ScanSearch className="h-4 w-4" /> Check an image
              </Link>
            </Button>
            <Button asChild variant="outline" className="rounded-xl">
              <Link to="/monitor">
                <Video className="h-4 w-4" /> Live &amp; Video
              </Link>
            </Button>
            <Button asChild variant="outline" className="rounded-xl">
              <Link to="/alerts">
                <BellRing className="h-4 w-4" /> Alerts
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Active alerts"
          value={stats?.active}
          icon={Siren}
          hint={noData ?? "need acknowledgement"}
          index={0}
        />
        <StatCard
          label="Alerts (24 h)"
          value={stats?.today}
          icon={CalendarClock}
          hint={noData}
          index={1}
        />
        <StatCard
          label="Alerts (all time)"
          value={stats?.total}
          icon={BellRing}
          hint={noData}
          index={2}
        />
        <StatCard
          label="Active cameras"
          value={cameras.filter((c) => c.active).length}
          icon={CameraIcon}
          hint={`${cameras.length} configured`}
          index={3}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[3fr_2fr]">
        <Panel title="Map — last 7 days" bodyClassName="p-2 sm:p-3">
          {center && (
            <ThreatMap
              center={center}
              cameras={cameras}
              alerts={recent.filter((a) => a.location)}
              height={380}
            />
          )}
        </Panel>
        <Panel
          title="Recent alerts"
          actions={
            <Link to="/alerts" className="text-xs text-primary underline">
              All alerts
            </Link>
          }
        >
          <ul className="space-y-2 text-sm">
            {recent.slice(0, 7).map((a) => (
              <li
                key={a.id}
                className="flex items-center gap-2 rounded-xl border border-border/60 px-3 py-2"
              >
                <LevelBadge level={a.level} />
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium">{countsText(a.counts)}</span>
                  <span className="text-muted-foreground"> · {a.cameraName || "no camera"}</span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {timeAgo(a.createdAt)}
                </span>
              </li>
            ))}
            {!recent.length && (
              <li className="py-6 text-center text-muted-foreground">
                No alerts in the last 7 days. 🌿
              </li>
            )}
          </ul>
        </Panel>
      </div>

      <Panel title="Alerts by animal — last 7 days">
        {chart.length ? (
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                <XAxis dataKey="animal" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} width={30} />
                <Tooltip />
                <Bar dataKey="count" name="Alerts" fill="var(--primary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">No data yet.</p>
        )}
      </Panel>
    </div>
  );
}
