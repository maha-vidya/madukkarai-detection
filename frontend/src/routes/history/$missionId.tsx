import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  Check,
  Clock,
  Download,
  Layers,
  Printer,
  Radar,
  ShieldAlert,
  Square,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { StatusBadge } from "@/components/ui-kit/StatusBadge";
import { Button } from "@/components/ui/button";
import {
  alertApi,
  apiError,
  missionApi,
  notifyMissionsChanged,
  SOURCE_LABEL,
  type Mission,
  type ThreatAlert,
} from "@/api/threat";
import { AlertImage } from "@/components/threat/AlertImage";
import { LevelBadge } from "@/components/threat/LevelBadge";
import { notifyAlertsChanged } from "@/components/threat/AlertWatcher";
import { downloadCsv } from "@/lib/csv";
import { LEVEL_COLOR, countsText } from "@/lib/threat-ui";
import { SOURCE_ICON, fmtDate, fmtDuration } from "@/lib/mission-ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/history/$missionId")({
  head: () => ({
    meta: [{ title: "Mission | Madukkarai Animal Threat Watch" }],
  }),
  component: MissionDetailPage,
});

function MissionDetailPage() {
  const { missionId } = Route.useParams();
  const navigate = useNavigate();
  const [mission, setMission] = useState<Mission | null>(null);
  const [alerts, setAlerts] = useState<ThreatAlert[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { data } = await missionApi.get(missionId);
      setMission(data.mission);
      setAlerts(data.alerts);
      setError(null);
    } catch (e) {
      setError(apiError(e, "Could not load this mission"));
    }
  }, [missionId]);

  useEffect(() => {
    void load();
  }, [load]);

  // A running mission keeps updating.
  useEffect(() => {
    if (mission?.status !== "active") return;
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [mission?.status, load]);

  if (error) {
    return (
      <div className="space-y-4">
        <BackLink />
        <Panel>
          <p className="py-8 text-center text-sm text-muted-foreground">{error}</p>
        </Panel>
      </div>
    );
  }
  if (!mission) return <p className="py-10 text-center text-sm text-muted-foreground">Loading…</p>;

  const Icon = SOURCE_ICON[mission.source];
  const sightings = alerts.reduce((n, a) => n + (a.sightings || 1), 0);

  const exportCsv = () =>
    downloadCsv(
      `mission-${mission.id}.csv`,
      [
        "alert_id",
        "time",
        "last_seen",
        "level",
        "animal",
        "counts",
        "sightings",
        "camera",
        "status",
        "acknowledged_by",
        "note",
      ],
      alerts.map((a) => [
        a.id,
        a.createdAt,
        a.lastSeenAt,
        a.level,
        a.primaryLabel,
        countsText(a.counts),
        a.sightings,
        a.cameraName,
        a.status,
        a.acknowledgedBy ?? "",
        a.note ?? "",
      ]),
    );

  const end = async () => {
    try {
      await missionApi.end(mission.id);
      notifyMissionsChanged();
      await load();
    } catch (e) {
      toast.error(apiError(e, "Could not end the mission"));
    }
  };

  const remove = async () => {
    if (!window.confirm("Delete this mission? Its alerts stay in the alert log.")) return;
    try {
      await missionApi.remove(mission.id);
      notifyMissionsChanged();
      toast.success("Mission deleted");
      void navigate({ to: "/history" });
    } catch (e) {
      toast.error(apiError(e, "Could not delete"));
    }
  };

  const acknowledge = async (a: ThreatAlert) => {
    try {
      await alertApi.acknowledge(a.id);
      notifyAlertsChanged();
      await load();
    } catch (e) {
      toast.error(apiError(e, "Could not acknowledge"));
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <BackLink />
      <PageHeader
        title={mission.name}
        description={`${SOURCE_LABEL[mission.source]} mission · started ${fmtDate(mission.startedAt)}${mission.createdBy ? ` by ${mission.createdBy}` : ""}`}
        actions={
          <>
            <StatusBadge
              tone={mission.status === "active" ? "critical" : "idle"}
              label={mission.status === "active" ? "Live" : "Ended"}
              pulse={mission.status === "active"}
            />
            {mission.status === "active" && (
              <Button variant="outline" className="rounded-xl" onClick={end}>
                <Square className="h-4 w-4" /> End mission
              </Button>
            )}
            <Button
              variant="outline"
              className="rounded-xl print:hidden"
              onClick={exportCsv}
              disabled={!alerts.length}
            >
              <Download className="h-4 w-4" /> Export CSV
            </Button>
            <Button
              variant="outline"
              className="rounded-xl print:hidden"
              onClick={() => window.print()}
            >
              <Printer className="h-4 w-4" /> Print / PDF
            </Button>
            <Button
              variant="outline"
              className="rounded-xl text-destructive print:hidden"
              onClick={remove}
            >
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Tile
          icon={<Icon className="h-4 w-4" />}
          label="Source"
          value={SOURCE_LABEL[mission.source]}
          sub={mission.mediaName || mission.cameraName || "—"}
        />
        <Tile
          icon={<Clock className="h-4 w-4" />}
          label="Duration"
          value={fmtDuration(mission)}
          sub={
            mission.endedAt
              ? `ended ${new Date(mission.endedAt).toLocaleTimeString()}`
              : mission.status
          }
        />
        <Tile
          icon={<Radar className="h-4 w-4" />}
          label="Frames scanned"
          value={String(mission.framesScanned)}
          sub={`${mission.threatFrames} with a threat`}
        />
        <Tile
          icon={<Layers className="h-4 w-4" />}
          label="Detections"
          value={String(mission.detections)}
          sub="boxes over all frames"
        />
        <Tile
          icon={<ShieldAlert className="h-4 w-4" />}
          label="Alerts"
          value={String(mission.alertCount)}
          sub={`${sightings} sighting${sightings === 1 ? "" : "s"}`}
        />
        <Tile
          icon={<ShieldAlert className="h-4 w-4" />}
          label="Highest level"
          value={mission.topLevel ? mission.topLevel.toUpperCase() : "None"}
          color={mission.topLevel ? LEVEL_COLOR[mission.topLevel] : undefined}
          sub={mission.topLevel ? "threat raised" : "all clear"}
        />
      </div>

      {mission.source === "video" && mission.status === "ended" && mission.completed !== null && (
        <VideoCoverageBanner mission={mission} />
      )}

      <Panel
        title="Objects found"
        subtitle={`Most of each class seen in one frame · searched for: ${mission.classes.join(", ") || "standard model"}`}
      >
        {Object.keys(mission.objects).length ? (
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(mission.objects)
              .sort((a, b) => b[1] - a[1])
              .map(([k, n]) => (
                <span key={k} className="rounded-full bg-muted px-2.5 py-0.5 text-sm">
                  <span className="font-mono">{n}</span> {k}
                </span>
              ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing was found.</p>
        )}
      </Panel>

      <Panel
        title="Sightings"
        subtitle={
          alerts.length
            ? `${alerts.length} alert${alerts.length === 1 ? "" : "s"} raised in this mission`
            : undefined
        }
      >
        {alerts.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No threat animals in this mission. 🌿
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {alerts.map((a) => (
              <article
                key={a.id}
                className="overflow-hidden rounded-xl border border-border/60 break-inside-avoid"
              >
                <AlertImage alert={a} />
                <div className="space-y-1.5 p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <LevelBadge level={a.level} />
                    <span className="font-semibold">{countsText(a.counts)}</span>
                    {a.sightings > 1 && (
                      <span className="text-xs text-muted-foreground">seen {a.sightings}×</span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    First {new Date(a.createdAt).toLocaleTimeString()}
                    {a.sightings > 1
                      ? ` · last ${new Date(a.lastSeenAt).toLocaleTimeString()}`
                      : ""}
                    {a.cameraName ? ` · ${a.cameraName}` : ""}
                  </p>
                  {a.status === "active" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-xl print:hidden"
                      onClick={() => void acknowledge(a)}
                    >
                      <Check className="h-4 w-4" /> Acknowledge
                    </Button>
                  ) : (
                    <p className="text-xs text-success">
                      Acknowledged{a.acknowledgedBy ? ` by ${a.acknowledgedBy}` : ""}
                      {a.note ? ` — ${a.note}` : ""}
                    </p>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}

function BackLink() {
  return (
    <Link
      to="/history"
      className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground print:hidden"
    >
      <ArrowLeft className="h-4 w-4" /> Mission Report
    </Link>
  );
}

function Tile({
  icon,
  label,
  value,
  sub,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  color?: string;
}) {
  return (
    <div className="glass-panel rounded-2xl p-4">
      <div className="flex items-center justify-between text-muted-foreground">
        <p className="text-[10px] tracking-[0.16em] uppercase">{label}</p>
        {icon}
      </div>
      <p
        className="mt-2 truncate font-mono text-xl font-semibold"
        style={color ? { color } : undefined}
      >
        {value}
      </p>
      {sub && <p className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

/** Tells the reader whether the whole video was analysed. */
function VideoCoverageBanner({ mission }: { mission: Mission }) {
  const dur = mission.mediaDuration ?? 0;
  const cov = Math.min(mission.coveredSeconds ?? 0, dur);
  const pct = dur ? Math.round((cov / dur) * 100) : 0;
  const ok = mission.completed === true;
  return (
    <div
      role="status"
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 text-sm",
        ok ? "border-success/40 bg-success/10" : "border-warning/50 bg-warning/10",
      )}
    >
      {ok ? (
        <CheckCircle2 className="h-5 w-5 shrink-0 text-success" />
      ) : (
        <AlertTriangle className="h-5 w-5 shrink-0 text-warning" />
      )}
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {ok ? "Video analysis complete" : "Video analysis NOT completed"}
        </p>
        <p className="text-muted-foreground">
          {ok
            ? `The whole video (${fmtSecs(dur)}) was scanned.`
            : `Only ${fmtSecs(cov)} of ${fmtSecs(dur)} (${pct}%) was scanned${
                mission.skippedSeconds
                  ? `, ${fmtSecs(mission.skippedSeconds)} skipped by seeking`
                  : ""
              }. Animals in the rest of the video may have been missed — run the video again to finish.`}
        </p>
      </div>
    </div>
  );
}

const fmtSecs = (s: number) => {
  const t = Math.round(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};
