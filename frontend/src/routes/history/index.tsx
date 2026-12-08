import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Download, RefreshCw, Search } from "lucide-react";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  apiError,
  missionApi,
  MISSIONS_CHANGED,
  SOURCE_LABEL,
  type Mission,
  type MissionSource,
  type Range,
} from "@/api/threat";
import { LevelBadge } from "@/components/threat/LevelBadge";
import { downloadCsv } from "@/lib/csv";
import { SOURCE_ICON, fmtDate, fmtDuration } from "@/lib/mission-ui";
import { cn } from "@/lib/utils";

interface Filters {
  q?: string;
  source?: MissionSource;
  range?: Range;
  threats?: boolean;
  page?: number;
}

const SOURCES: MissionSource[] = ["drone", "webcam", "video", "image"];
const RANGES: { v: Range; label: string }[] = [
  { v: "all", label: "All time" },
  { v: "today", label: "Today" },
  { v: "7d", label: "Last 7 days" },
  { v: "30d", label: "Last 30 days" },
];

export const Route = createFileRoute("/history/")({
  head: () => ({
    meta: [
      { title: "Mission Report | Madukkarai Animal Threat Watch" },
      {
        name: "description",
        content: "Every drone, webcam, video and image scan with its sightings.",
      },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): Filters => ({
    q: typeof s.q === "string" && s.q ? s.q : undefined,
    source: SOURCES.includes(s.source as MissionSource) ? (s.source as MissionSource) : undefined,
    range: ["today", "7d", "30d"].includes(s.range as string) ? (s.range as Range) : undefined,
    threats: s.threats === true || s.threats === "1" ? true : undefined,
    page: Number(s.page) > 1 ? Number(s.page) : undefined,
  }),
  component: MissionReportPage,
});

function MissionReportPage() {
  const f = Route.useSearch();
  const navigate = useNavigate({ from: "/history/" });
  const [term, setTerm] = useState(f.q ?? "");
  const [missions, setMissions] = useState<Mission[] | null>(null);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const set = (patch: Partial<Filters>) =>
    void navigate({ search: (s: Filters) => ({ ...s, page: undefined, ...patch }), replace: true });

  useEffect(() => setTerm(f.q ?? ""), [f.q]);
  // Debounced search box -> URL.
  useEffect(() => {
    const t = setTimeout(() => {
      if ((term.trim() || undefined) !== f.q) set({ q: term.trim() || undefined });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  const params = {
    q: f.q,
    source: f.source,
    range: f.range ?? "all",
    threats: f.threats ? ("1" as const) : undefined,
    page: f.page ?? 1,
    limit: 25,
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await missionApi.list(params);
      setMissions(data.missions);
      setTotal(data.total);
      setPages(data.pages);
      setError(null);
    } catch (e) {
      setError(apiError(e, "Unable to load missions"));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.q, f.source, f.range, f.threats, f.page]);

  useEffect(() => {
    void load();
    window.addEventListener(MISSIONS_CHANGED, load);
    return () => window.removeEventListener(MISSIONS_CHANGED, load);
  }, [load]);

  const exportCsv = async () => {
    const { data } = await missionApi.list({ ...params, page: 1, limit: 100 });
    downloadCsv(
      "missions.csv",
      [
        "id",
        "name",
        "source",
        "status",
        "started",
        "ended",
        "camera",
        "searched",
        "frames",
        "detections",
        "alerts",
        "top_level",
        "objects",
        "video_complete",
      ],
      data.missions.map((m) => [
        m.id,
        m.name,
        m.source,
        m.status,
        m.startedAt,
        m.endedAt ?? "",
        m.cameraName,
        m.classes.join("; "),
        m.framesScanned,
        m.detections,
        m.alertCount,
        m.topLevel ?? "",
        Object.entries(m.objects)
          .map(([k, n]) => `${n} ${k}`)
          .join("; "),
        m.completed === null ? "" : m.completed ? "yes" : "no",
      ]),
    );
  };

  const select = "h-10 rounded-xl border border-input bg-background px-3 text-sm";

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title="Mission Report"
        description="Every drone, webcam and video scan and every image check, with what was found."
        actions={
          <Button
            variant="outline"
            className="rounded-xl"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} /> Refresh
          </Button>
        }
      />

      <Panel>
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Search mission name, camera, file or class…"
              className="rounded-xl pl-9"
              aria-label="Search missions"
            />
          </div>
          <Button
            variant={f.threats ? "default" : "outline"}
            className="rounded-xl"
            onClick={() => set({ threats: f.threats ? undefined : true })}
            aria-pressed={Boolean(f.threats)}
          >
            Alerts only
          </Button>
          <select
            className={select}
            value={f.source ?? ""}
            onChange={(e) =>
              set({ source: (e.target.value || undefined) as MissionSource | undefined })
            }
            aria-label="Source"
          >
            <option value="">All sources</option>
            {SOURCES.map((s) => (
              <option key={s} value={s}>
                {SOURCE_LABEL[s]}
              </option>
            ))}
          </select>
          <select
            className={select}
            value={f.range ?? "all"}
            onChange={(e) =>
              set({ range: e.target.value === "all" ? undefined : (e.target.value as Range) })
            }
            aria-label="Time range"
          >
            {RANGES.map((r) => (
              <option key={r.v} value={r.v}>
                {r.label}
              </option>
            ))}
          </select>
          <Button
            variant="outline"
            className="rounded-xl"
            onClick={() => void exportCsv()}
            disabled={!total}
          >
            <Download className="h-4 w-4" /> Export CSV
          </Button>
        </div>

        <div className="mt-4">
          {error ? (
            <div className="py-10 text-center">
              <p className="text-sm text-muted-foreground">{error}</p>
              <Button variant="outline" className="mt-3 rounded-xl" onClick={() => void load()}>
                Retry
              </Button>
            </div>
          ) : missions === null ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Loading…</p>
          ) : missions.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No missions match.{" "}
              <Link to="/webcam" className="text-primary underline">
                Start one
              </Link>{" "}
              or{" "}
              <Link to="/image-detection" className="text-primary underline">
                check an image
              </Link>
              .
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border/60">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="bg-muted/40 text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-medium">Mission</th>
                    <th className="px-3 py-2.5 text-left font-medium">Source</th>
                    <th className="px-3 py-2.5 text-left font-medium">Started</th>
                    <th className="px-3 py-2.5 text-left font-medium">Duration</th>
                    <th className="px-3 py-2.5 text-right font-medium">Frames</th>
                    <th className="px-3 py-2.5 text-left font-medium">Found</th>
                    <th className="px-3 py-2.5 text-left font-medium">Alerts</th>
                  </tr>
                </thead>
                <tbody>
                  {missions.map((m) => {
                    const Icon = SOURCE_ICON[m.source];
                    return (
                      <tr
                        key={m.id}
                        className="cursor-pointer border-t border-border/40 hover:bg-muted/30"
                        onClick={() =>
                          void navigate({ to: "/history/$missionId", params: { missionId: m.id } })
                        }
                      >
                        <td className="max-w-72 px-3 py-2.5">
                          <Link
                            to="/history/$missionId"
                            params={{ missionId: m.id }}
                            className="block truncate font-medium hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {m.name}
                          </Link>
                          <span className="block truncate text-xs text-muted-foreground">
                            {m.cameraName || m.mediaName || "—"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="inline-flex items-center gap-1.5">
                            <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                            {SOURCE_LABEL[m.source]}
                          </span>
                          {m.status === "active" && (
                            <span className="ml-2 rounded-full bg-destructive/10 px-1.5 py-0.5 text-[10px] font-bold text-destructive uppercase">
                              live
                            </span>
                          )}
                          {m.source === "video" && m.completed === true && (
                            <span className="ml-2 rounded-full bg-success/10 px-1.5 py-0.5 text-[10px] font-bold text-success uppercase">
                              complete
                            </span>
                          )}
                          {m.source === "video" && m.completed === false && (
                            <span
                              className="ml-2 rounded-full bg-warning/15 px-1.5 py-0.5 text-[10px] font-bold text-warning uppercase"
                              title={`Only ${Math.round(m.coveredSeconds ?? 0)} of ${Math.round(m.mediaDuration ?? 0)} seconds scanned`}
                            >
                              incomplete
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">{fmtDate(m.startedAt)}</td>
                        <td className="px-3 py-2.5 font-mono text-xs">{fmtDuration(m)}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{m.framesScanned}</td>
                        <td className="max-w-52 truncate px-3 py-2.5 text-xs">
                          {Object.keys(m.objects).length
                            ? Object.entries(m.objects)
                                .map(([k, n]) => `${n} ${k}`)
                                .join(", ")
                            : "nothing"}
                        </td>
                        <td className="px-3 py-2.5">
                          {m.alertCount ? (
                            <span className="inline-flex items-center gap-2">
                              {m.topLevel && <LevelBadge level={m.topLevel} />}
                              <span className="font-mono">{m.alertCount}</span>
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
          )}
        </div>

        {pages > 1 && (
          <div className="mt-3 flex items-center justify-between text-sm text-muted-foreground">
            <span>
              {total} missions · page {f.page ?? 1} of {pages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl"
                disabled={(f.page ?? 1) <= 1}
                onClick={() =>
                  void navigate({
                    search: (s: Filters) => ({ ...s, page: (s.page ?? 1) - 1 || undefined }),
                  })
                }
              >
                <ChevronLeft className="h-4 w-4" /> Prev
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl"
                disabled={(f.page ?? 1) >= pages}
                onClick={() =>
                  void navigate({ search: (s: Filters) => ({ ...s, page: (s.page ?? 1) + 1 }) })
                }
              >
                Next <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
