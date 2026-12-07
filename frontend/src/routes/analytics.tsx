import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { Button } from "@/components/ui/button";
import {
  analyticsApi,
  apiError,
  MISSIONS_CHANGED,
  SOURCE_LABEL,
  type Analytics,
  type MissionSource,
  type Range,
} from "@/api/threat";
import { ALERTS_CHANGED } from "@/components/threat/AlertWatcher";
import { downloadCsv } from "@/lib/csv";
import { LEVELS, LEVEL_COLOR, LEVEL_LABEL } from "@/lib/threat-ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/analytics")({
  head: () => ({
    meta: [
      { title: "Analytics | Madukkarai Animal Threat Watch" },
      { name: "description", content: "Trends from real missions and alerts." },
    ],
  }),
  component: AnalyticsPage,
});

const SOURCES: (MissionSource | "all")[] = ["all", "drone", "webcam", "video", "image"];
const RANGES: { v: Range; label: string }[] = [
  { v: "today", label: "Today" },
  { v: "7d", label: "7 days" },
  { v: "30d", label: "30 days" },
  { v: "all", label: "All" },
];

const tooltipStyle = {
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    fontSize: 12,
  },
  cursor: { fill: "var(--muted)", opacity: 0.4 },
};

function AnalyticsPage() {
  const [source, setSource] = useState<MissionSource | "all">("all");
  const [range, setRange] = useState<Range>("30d");
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await analyticsApi.get({ range, source });
      setData(data);
      setError(null);
    } catch (e) {
      setError(apiError(e, "Could not load analytics"));
    } finally {
      setLoading(false);
    }
  }, [range, source]);

  useEffect(() => {
    void load();
    window.addEventListener(MISSIONS_CHANGED, load);
    window.addEventListener(ALERTS_CHANGED, load);
    return () => {
      window.removeEventListener(MISSIONS_CHANGED, load);
      window.removeEventListener(ALERTS_CHANGED, load);
    };
  }, [load]);

  const t = data?.totals;
  const perDay = (data?.perDay ?? []).map((d) => ({ ...d, day: d.date.slice(5) }));
  const animals = (data?.byAnimal ?? []).map((a) => ({
    name: a.label,
    Alerts: a.alerts,
    Sightings: a.sightings,
  }));
  const levels = LEVELS.map((l) => ({
    level: l,
    name: LEVEL_LABEL[l],
    Alerts: data?.byLevel[l] ?? 0,
  }));
  const hours = (data?.byHour ?? []).map((h) => ({
    hour: String(h.hour).padStart(2, "0"),
    Alerts: h.count,
  }));
  const hasAlerts = Boolean(t?.alerts);

  const exportCsv = () =>
    data &&
    downloadCsv(
      `analytics-${source}-${range}.csv`,
      ["date", "missions", "frames", "detections", "alerts", "critical", "high", "medium", "low"],
      data.perDay.map((d) => [
        d.date,
        d.missions,
        d.frames,
        d.detections,
        d.alerts,
        d.critical,
        d.high,
        d.medium,
        d.low,
      ]),
    );

  const chip = (on: boolean) =>
    cn(
      "rounded-xl border px-3 py-1.5 text-sm transition-colors",
      on ? "border-primary bg-primary/10 font-medium" : "border-border/60 hover:bg-muted/40",
    );

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title="Analytics"
        description="Trends from the real missions and alerts — when and where animals turn up."
        actions={
          <>
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => void load()}
              disabled={loading}
            >
              <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} /> Refresh
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={exportCsv}
              disabled={!perDay.length}
            >
              <Download className="h-4 w-4" /> CSV
            </Button>
          </>
        }
      />

      <Panel>
        <div className="flex flex-wrap items-center gap-2">
          {SOURCES.map((s) => (
            <button
              key={s}
              type="button"
              className={chip(source === s)}
              aria-pressed={source === s}
              onClick={() => setSource(s)}
            >
              {s === "all" ? "All sources" : SOURCE_LABEL[s]}
            </button>
          ))}
          <span className="mx-1 hidden h-6 w-px bg-border sm:block" />
          {RANGES.map((r) => (
            <button
              key={r.v}
              type="button"
              className={chip(range === r.v)}
              aria-pressed={range === r.v}
              onClick={() => setRange(r.v)}
            >
              {r.label}
            </button>
          ))}
        </div>
        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
      </Panel>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {(
          [
            ["Missions", t?.missions],
            ["Frames scanned", t?.frames],
            ["Objects detected", t?.detections],
            ["Alerts", t?.alerts],
            ["Sightings", t?.sightings],
            ["Active now", t?.activeAlerts],
          ] as const
        ).map(([label, v]) => (
          <div key={label} className="glass-panel rounded-2xl p-4">
            <p className="text-[10px] tracking-[0.16em] text-muted-foreground uppercase">{label}</p>
            <p className="mt-2 font-mono text-2xl font-semibold">{v ?? "—"}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel title="Alerts per day" subtitle="By threat level">
          <ChartBox empty={!hasAlerts}>
            <BarChart data={perDay}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={32} />
              <Tooltip {...tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {[...LEVELS].reverse().map((l, i, arr) => (
                <Bar
                  key={l}
                  dataKey={l}
                  name={LEVEL_LABEL[l]}
                  stackId="a"
                  fill={LEVEL_COLOR[l]}
                  stroke="var(--card)"
                  strokeWidth={1}
                  maxBarSize={28}
                  radius={i === arr.length - 1 ? [4, 4, 0, 0] : 0}
                />
              ))}
            </BarChart>
          </ChartBox>
        </Panel>

        <Panel title="Missions per day" subtitle="Scans run (all sources)">
          <ChartBox empty={!t?.missions}>
            <BarChart data={perDay}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={32} />
              <Tooltip {...tooltipStyle} />
              <Bar
                dataKey="missions"
                name="Missions"
                fill="var(--chart-2)"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
            </BarChart>
          </ChartBox>
        </Panel>

        <Panel title="Alerts by animal" subtitle="Alerts raised and total sightings">
          <ChartBox empty={!animals.length}>
            <BarChart data={animals} layout="vertical" margin={{ left: 12 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} opacity={0.3} />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} width={120} />
              <Tooltip {...tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Alerts" fill="var(--chart-1)" radius={[0, 4, 4, 0]} maxBarSize={18} />
              <Bar
                dataKey="Sightings"
                fill="var(--chart-3)"
                radius={[0, 4, 4, 0]}
                maxBarSize={18}
              />
            </BarChart>
          </ChartBox>
        </Panel>

        <Panel title="Alerts by level">
          <ChartBox empty={!hasAlerts}>
            <BarChart data={levels}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={32} />
              <Tooltip {...tooltipStyle} />
              <Bar
                dataKey="Alerts"
                radius={[4, 4, 0, 0]}
                maxBarSize={56}
                label={{ position: "top", fontSize: 12, fill: "var(--foreground)" }}
              >
                {levels.map((l) => (
                  <Cell key={l.level} fill={LEVEL_COLOR[l.level]} />
                ))}
              </Bar>
            </BarChart>
          </ChartBox>
        </Panel>

        <Panel title="Alerts by hour of day" subtitle="India time — when animals move">
          <ChartBox empty={!hasAlerts}>
            <BarChart data={hours}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
              <XAxis dataKey="hour" tick={{ fontSize: 10 }} interval={1} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={32} />
              <Tooltip {...tooltipStyle} labelFormatter={(h) => `${h}:00 – ${h}:59`} />
              <Bar dataKey="Alerts" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ChartBox>
        </Panel>

        <Panel title="Alerts by camera">
          <ChartBox empty={!data?.byCamera.length}>
            <BarChart data={data?.byCamera ?? []} layout="vertical" margin={{ left: 12 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} opacity={0.3} />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} width={150} />
              <Tooltip {...tooltipStyle} />
              <Bar
                dataKey="count"
                name="Alerts"
                fill="var(--chart-2)"
                radius={[0, 4, 4, 0]}
                maxBarSize={18}
              />
            </BarChart>
          </ChartBox>
        </Panel>

        <Panel
          title="Objects found"
          subtitle="Everything YOLOE found (threat or not), most per frame summed over missions"
          className="xl:col-span-2"
        >
          <ChartBox empty={!data?.objects.length} height="h-60">
            <BarChart data={data?.objects ?? []}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={32} />
              <Tooltip {...tooltipStyle} />
              <Bar
                dataKey="count"
                name="Objects"
                fill="var(--chart-5)"
                radius={[4, 4, 0, 0]}
                maxBarSize={48}
              />
            </BarChart>
          </ChartBox>
        </Panel>
      </div>
    </div>
  );
}

function ChartBox({
  empty,
  children,
  height = "h-64",
}: {
  empty: boolean;
  children: React.ReactElement;
  height?: string;
}) {
  if (empty) {
    return (
      <div className={`grid ${height} place-items-center text-sm text-muted-foreground`}>
        No data for this filter yet.
      </div>
    );
  }
  return (
    <div className={height}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}
