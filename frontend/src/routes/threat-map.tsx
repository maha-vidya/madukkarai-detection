import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { Button } from "@/components/ui/button";
import {
  alertApi,
  apiError,
  cameraApi,
  type Camera,
  type LatLng,
  type ThreatAlert,
} from "@/api/threat";
import { ThreatMap } from "@/components/threat/ThreatMap";
import { LevelBadge } from "@/components/threat/LevelBadge";
import { ALERTS_CHANGED } from "@/components/threat/AlertWatcher";
import { LEVELS, LEVEL_COLOR, LEVEL_LABEL, countsText, timeAgo } from "@/lib/threat-ui";

export const Route = createFileRoute("/threat-map")({
  head: () => ({
    meta: [
      { title: "Threat Map | Madukkarai Animal Threat Watch" },
      {
        name: "description",
        content: "Map of cameras and animal-threat alerts around Madukkarai.",
      },
    ],
  }),
  component: ThreatMapPage,
});

const RANGES = { "24h": 1, "7d": 7, "30d": 30 } as const;

function ThreatMapPage() {
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [center, setCenter] = useState<LatLng | null>(null);
  const [alerts, setAlerts] = useState<ThreatAlert[]>([]);
  const [range, setRange] = useState<keyof typeof RANGES>("7d");

  const load = useCallback(async () => {
    try {
      const since = new Date(Date.now() - RANGES[range] * 86400000).toISOString();
      const [c, a] = await Promise.all([cameraApi.list(), alertApi.list({ since, limit: 200 })]);
      setCameras(c.data.cameras);
      setCenter((prev) => prev ?? c.data.cameras[0]?.location ?? c.data.mapCenter);
      setAlerts(a.data.alerts);
    } catch (e) {
      toast.error(apiError(e, "Could not load map data"));
      setCenter((prev) => prev ?? { lat: 10.9037, lng: 76.9618 });
    }
  }, [range]);

  useEffect(() => {
    void load();
    const id = setInterval(load, 15000);
    window.addEventListener(ALERTS_CHANGED, load);
    return () => {
      clearInterval(id);
      window.removeEventListener(ALERTS_CHANGED, load);
    };
  }, [load]);

  const located = alerts.filter((a) => a.location);
  const active = alerts.filter((a) => a.status === "active");

  return (
    <div className="space-y-4">
      <PageHeader
        title="Threat Map"
        description="Cameras (green) and alerts by threat level. Pulsing rings are active alerts."
        actions={
          <div className="flex gap-1">
            {(Object.keys(RANGES) as (keyof typeof RANGES)[]).map((r) => (
              <Button
                key={r}
                size="sm"
                variant={range === r ? "default" : "outline"}
                className="rounded-lg"
                onClick={() => setRange(r)}
              >
                {r}
              </Button>
            ))}
          </div>
        }
      />
      <div className="grid gap-3 xl:grid-cols-[3fr_1fr]">
        <Panel bodyClassName="p-2 sm:p-3">
          {center && <ThreatMap center={center} cameras={cameras} alerts={located} height={560} />}
          <div className="mt-3 flex flex-wrap items-center gap-4 px-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full border-2 border-slate-900 bg-green-500" />{" "}
              Camera
            </span>
            {LEVELS.map((l) => (
              <span key={l} className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-full" style={{ background: LEVEL_COLOR[l] }} />{" "}
                {LEVEL_LABEL[l]}
              </span>
            ))}
            <span>
              {alerts.length - located.length > 0 &&
                `${alerts.length - located.length} alert(s) without a camera are not on the map.`}
            </span>
          </div>
        </Panel>
        <Panel title="Active alerts" subtitle={`${active.length} in the last ${range}`}>
          <ul className="space-y-2 text-sm">
            {active.slice(0, 12).map((a) => (
              <li key={a.id} className="rounded-xl border border-border/60 p-2.5">
                <div className="flex items-center gap-2">
                  <LevelBadge level={a.level} />
                  <span className="font-medium">{countsText(a.counts)}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {a.cameraName || "No camera"} · {timeAgo(a.createdAt)}
                </p>
              </li>
            ))}
            {!active.length && <li className="text-muted-foreground">No active alerts. 🌿</li>}
          </ul>
          <Button asChild variant="outline" className="mt-3 w-full rounded-xl">
            <Link to="/alerts">Open alert log</Link>
          </Button>
          {!cameras.length && (
            <p className="mt-3 text-xs text-muted-foreground">
              No cameras yet.{" "}
              <Link to="/alerts" search={{ tab: "cameras" }} className="text-primary underline">
                Add cameras
              </Link>{" "}
              so alerts appear on the map.
            </p>
          )}
        </Panel>
      </div>
    </div>
  );
}
