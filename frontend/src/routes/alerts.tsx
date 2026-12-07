import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Mail,
  MapPin,
  MessageCircle,
  RefreshCw,
  Smartphone,
} from "lucide-react";
import { toast } from "sonner";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TabToolbar } from "@/components/threat/TabToolbar";
import { CamerasPanel } from "@/components/threat/CamerasPanel";
import { ThreatSettingsPanel } from "@/components/threat/ThreatSettingsPanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { alertApi, apiError, type AlertNotification, type ThreatAlert } from "@/api/threat";
import { AlertImage } from "@/components/threat/AlertImage";
import { LevelBadge } from "@/components/threat/LevelBadge";
import { ALERTS_CHANGED, notifyAlertsChanged } from "@/components/threat/AlertWatcher";
import { LEVELS, LEVEL_COLOR, LEVEL_LABEL, countsText, timeAgo } from "@/lib/threat-ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/alerts")({
  head: () => ({
    meta: [
      { title: "Alerts & Cameras | Madukkarai Animal Threat Watch" },
      {
        name: "description",
        content: "Alert log, camera locations, threat levels and notification channels.",
      },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } =>
    TABS.includes(s.tab as Tab) ? { tab: s.tab as Tab } : {},
  component: AlertsPage,
});

const TABS = ["alerts", "cameras", "threats"] as const;
type Tab = (typeof TABS)[number];

function AlertsPage() {
  const { tab = "alerts" } = Route.useSearch();
  const navigate = useNavigate({ from: "/alerts" });
  return (
    <div className="space-y-4">
      <PageHeader
        title="Alerts & Cameras"
        description="The alert log, where each camera is, and which animals raise an alarm."
      />
      <Tabs
        value={tab}
        onValueChange={(v) =>
          void navigate({ search: v === "alerts" ? {} : { tab: v as Tab }, replace: true })
        }
      >
        <TabsList className="h-auto max-w-full flex-wrap justify-start rounded-xl">
          <TabsTrigger value="alerts">Alerts</TabsTrigger>
          <TabsTrigger value="cameras">Cameras</TabsTrigger>
          <TabsTrigger value="threats">
            Threat levels<span className="hidden sm:inline">&nbsp;&amp; notifications</span>
          </TabsTrigger>
        </TabsList>
        <TabsContent value="alerts" className="mt-4">
          <AlertsTab />
        </TabsContent>
        <TabsContent value="cameras" className="mt-4">
          <CamerasPanel />
        </TabsContent>
        <TabsContent value="threats" className="mt-4">
          <ThreatSettingsPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}

const CHANNEL_ICON = { email: Mail, sms: Smartphone, whatsapp: MessageCircle } as const;
const CHANNEL_NAME = { email: "Email", sms: "SMS", whatsapp: "WhatsApp" } as const;

function AlertsTab() {
  const [status, setStatus] = useState<"" | "active" | "acknowledged">("");
  const [level, setLevel] = useState("");
  const [alerts, setAlerts] = useState<ThreatAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { data } = await alertApi.list({
        status: status || undefined,
        level: level || undefined,
        limit: 100,
      });
      setAlerts(data.alerts);
    } catch (e) {
      toast.error(apiError(e, "Could not load alerts"));
    } finally {
      setLoading(false);
    }
  }, [status, level]);

  useEffect(() => {
    setLoading(true);
    void load();
    const id = setInterval(load, 15000);
    window.addEventListener(ALERTS_CHANGED, load);
    return () => {
      clearInterval(id);
      window.removeEventListener(ALERTS_CHANGED, load);
    };
  }, [load]);

  const update = (a: ThreatAlert) => setAlerts((list) => list.map((x) => (x.id === a.id ? a : x)));

  return (
    <div className="space-y-4">
      <TabToolbar
        description="Every animal-threat detection, newest first. Acknowledge once the field team has responded."
        actions={
          <Button variant="outline" className="rounded-xl" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
        }
      />

      <Panel>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {(["", "active", "acknowledged"] as const).map((s) => (
            <FilterChip key={s || "all"} active={status === s} onClick={() => setStatus(s)}>
              {s ? s[0].toUpperCase() + s.slice(1) : "All"}
            </FilterChip>
          ))}
          <span className="mx-2 h-5 w-px bg-border" />
          <FilterChip active={level === ""} onClick={() => setLevel("")}>
            Any level
          </FilterChip>
          {LEVELS.map((l) => (
            <FilterChip
              key={l}
              active={level === l}
              onClick={() => setLevel(l)}
              color={LEVEL_COLOR[l]}
            >
              {LEVEL_LABEL[l]}
            </FilterChip>
          ))}
        </div>
      </Panel>

      {loading && !alerts.length ? (
        <Panel>
          <p className="text-sm text-muted-foreground">Loading…</p>
        </Panel>
      ) : !alerts.length ? (
        <Panel>
          <p className="py-6 text-center text-sm text-muted-foreground">
            No alerts match these filters.
          </p>
        </Panel>
      ) : (
        <div className="space-y-3">
          {alerts.map((a) => (
            <AlertRow
              key={a.id}
              alert={a}
              open={open === a.id}
              onToggle={() => setOpen(open === a.id ? null : a.id)}
              onUpdate={update}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
  color,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  color?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition",
        active
          ? "border-primary bg-primary/10 font-semibold text-foreground"
          : "border-border/60 text-muted-foreground hover:text-foreground",
      )}
    >
      {color && <span className="h-2 w-2 rounded-full" style={{ background: color }} />}
      {children}
    </button>
  );
}

function AlertRow({
  alert: a,
  open,
  onToggle,
  onUpdate,
}: {
  alert: ThreatAlert;
  open: boolean;
  onToggle: () => void;
  onUpdate: (a: ThreatAlert) => void;
}) {
  const [note, setNote] = useState(a.note ?? "");
  const [saving, setSaving] = useState(false);

  const ack = async () => {
    setSaving(true);
    try {
      const { data } = await alertApi.acknowledge(a.id, note);
      onUpdate(data.alert);
      notifyAlertsChanged();
      toast.success("Alert acknowledged");
    } catch (e) {
      toast.error(apiError(e, "Could not acknowledge"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <article
      className={cn(
        "glass-panel overflow-hidden rounded-2xl border-l-4",
        a.status === "acknowledged" && "opacity-80",
      )}
      style={{ borderLeftColor: LEVEL_COLOR[a.level] }}
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left"
      >
        <LevelBadge level={a.level} />
        <span className="font-semibold">{countsText(a.counts)}</span>
        <span className="flex items-center gap-1 text-sm text-muted-foreground">
          <MapPin className="h-3.5 w-3.5" />
          {a.cameraName || "No camera"}
        </span>
        <span
          className="text-xs text-muted-foreground"
          title={new Date(a.createdAt).toLocaleString("en-IN")}
        >
          {timeAgo(a.createdAt)}
        </span>
        {a.sightings > 1 && (
          <span
            className="rounded-full border border-border/70 px-2 py-0.5 text-xs"
            title={`Last seen ${new Date(a.lastSeenAt).toLocaleString("en-IN")}`}
          >
            seen {a.sightings}× · last {timeAgo(a.lastSeenAt)}
          </span>
        )}
        {a.source === "live" && (
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">live</span>
        )}
        <span className="ml-auto flex items-center gap-2">
          <NotificationIcons list={a.notifications} />
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
              a.status === "active"
                ? "bg-destructive/10 text-destructive"
                : "bg-success/10 text-success",
            )}
          >
            {a.status}
          </span>
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {open && (
        <div className="grid gap-4 border-t border-border/60 p-4 lg:grid-cols-[3fr_2fr]">
          <AlertImage alert={a} />
          <div className="space-y-4 text-sm">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
              <dt className="text-muted-foreground">Time</dt>
              <dd>
                {new Date(a.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
              </dd>
              <dt className="text-muted-foreground">Source</dt>
              <dd>{a.source === "ingest" ? "Live camera" : "Uploaded image"}</dd>
              {a.location && (
                <>
                  <dt className="text-muted-foreground">Location</dt>
                  <dd>
                    <a
                      className="text-primary underline"
                      href={`https://maps.google.com/?q=${a.location.lat},${a.location.lng}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {a.location.lat.toFixed(5)}, {a.location.lng.toFixed(5)}
                    </a>
                  </dd>
                </>
              )}
              <dt className="text-muted-foreground">Detections</dt>
              <dd>
                {a.detections
                  .map((d) => `${d.threatLabel} ${(d.confidence * 100).toFixed(0)}%`)
                  .join(", ")}
              </dd>
              {a.status === "acknowledged" && (
                <>
                  <dt className="text-muted-foreground">Acknowledged</dt>
                  <dd>
                    {a.acknowledgedBy || "—"}
                    {a.acknowledgedAt && `, ${timeAgo(a.acknowledgedAt)}`}
                  </dd>
                </>
              )}
            </dl>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-muted-foreground uppercase">
                Notifications
              </p>
              {a.notifications.length ? (
                <ul className="space-y-1">
                  {a.notifications.map((n, i) => (
                    <li key={i} className="flex gap-2 text-xs">
                      <span className="w-20 font-medium">{CHANNEL_NAME[n.channel]}</span>
                      <span
                        className={cn(
                          n.status === "sent" && "text-success",
                          n.status === "failed" && "text-destructive",
                          n.status === "skipped" && "text-muted-foreground",
                        )}
                      >
                        {n.status}
                      </span>
                      <span className="truncate text-muted-foreground">{n.detail}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">
                  None sent (no channel configured on the server).
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Note, e.g. 'Herd moved back to forest, track cleared'"
                className="rounded-xl"
                maxLength={1000}
              />
              <Button className="w-full rounded-xl" onClick={ack} disabled={saving}>
                <Check className="h-4 w-4" />
                {a.status === "active" ? "Acknowledge" : "Save note"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}

function NotificationIcons({ list }: { list: AlertNotification[] }) {
  if (!list.length) return null;
  return (
    <span className="flex items-center gap-1">
      {list.map((n, i) => {
        const Icon = CHANNEL_ICON[n.channel];
        return (
          <Icon
            key={i}
            className={cn(
              "h-3.5 w-3.5",
              n.status === "sent"
                ? "text-success"
                : n.status === "failed"
                  ? "text-destructive"
                  : "text-muted-foreground",
            )}
            aria-label={`${n.channel}: ${n.status}`}
          />
        );
      })}
    </span>
  );
}
