import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Bell, Moon, Save, Sun, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { StatusBadge } from "@/components/ui-kit/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  apiError,
  streamApi,
  threatApi,
  type NotificationChannels,
  type StreamFeed,
} from "@/api/threat";
import { DroneAddress } from "@/components/threat/DroneAddress";
import { SOUND_CHANGED, SOUND_KEY } from "@/components/threat/AlertWatcher";
import { readPrefs, savePrefs, type Prefs } from "@/lib/prefs";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings | Madukkarai Animal Threat Watch" },
      {
        name: "description",
        content: "Drone camera, mission defaults, alerts, display and system status.",
      },
    ],
  }),
  component: SettingsPage,
});

const INTERVALS = [1, 2, 5, 10];

function SettingsPage() {
  const backendStatus = useAppStore((s) => s.backendStatus);
  const health = useAppStore((s) => s.health);
  const [prefs, setPrefs] = useState<Prefs>(readPrefs);

  const [feeds, setFeeds] = useState<{
    mediamtx: "online" | "offline";
    feeds: StreamFeed[];
    droneUrl: string;
  } | null>(null);
  const [search, setSearch] = useState("");
  const [savedSearch, setSavedSearch] = useState("");
  const [savingSearch, setSavingSearch] = useState(false);
  const [channels, setChannels] = useState<NotificationChannels | null>(null);
  const [sound, setSound] = useState(true);
  const [notifyPerm, setNotifyPerm] = useState<NotificationPermission | "unsupported">("default");

  const loadFeeds = useCallback(async () => {
    try {
      const { data } = await streamApi.feeds();
      setFeeds(data);
    } catch {
      setFeeds(null);
    }
  }, []);

  useEffect(() => {
    void loadFeeds();
    threatApi
      .getConfig()
      .then(({ data }) => {
        setSearch(data.defaultSearch);
        setSavedSearch(data.defaultSearch);
        setChannels(data.notifications);
      })
      .catch(() => {});
    setSound(localStorage.getItem(SOUND_KEY) !== "off");
    setNotifyPerm("Notification" in window ? Notification.permission : "unsupported");
  }, [loadFeeds]);

  const update = (p: Partial<Prefs>) => setPrefs(savePrefs(p));

  const saveSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSearch(true);
    try {
      const { data } = await threatApi.saveDefaultSearch(search);
      setSearch(data.defaultSearch);
      setSavedSearch(data.defaultSearch);
      toast.success("Default search saved");
    } catch (err) {
      toast.error(apiError(err, "Could not save the default search"));
    } finally {
      setSavingSearch(false);
    }
  };

  const toggleSound = (on: boolean) => {
    setSound(on);
    localStorage.setItem(SOUND_KEY, on ? "on" : "off");
    window.dispatchEvent(new Event(SOUND_CHANGED));
  };

  const askNotify = async () => {
    if (!("Notification" in window)) return;
    setNotifyPerm(await Notification.requestPermission());
  };

  const server = backendStatus === "online";
  const anyLive = Boolean(feeds?.feeds.some((f) => f.ready));
  const status: [string, boolean, string][] = [
    [
      "Server (backend)",
      server,
      server ? "Online" : "Offline — start it with npm run dev in backend/",
    ],
    [
      "Database (MongoDB)",
      server && health?.database === "connected",
      server && health?.database === "connected" ? "Connected" : "Not connected — start MongoDB",
    ],
    [
      "AI service",
      server && health?.ai?.status === "online",
      server && health?.ai?.status === "online"
        ? `Online${health.ai.yoloe ? " · YOLOE ready" : " · YOLOE not enabled"}`
        : "Offline — start the AI service on port 8000",
    ],
    [
      "Video server (MediaMTX)",
      feeds?.mediamtx === "online",
      feeds?.mediamtx === "online" ? "Online" : "Offline — needed for drone video (README)",
    ],
  ];

  const select = "h-10 w-full rounded-xl border border-input bg-background px-3 text-sm";
  const host = typeof window === "undefined" ? "this-pc" : window.location.hostname;

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title="Settings"
        description="Drone camera, mission defaults, alerts and display for this console."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel
          title="Connected drone (RTSP)"
          subtitle="Where the drone / gimbal camera video comes from"
          actions={
            <StatusBadge
              tone={anyLive ? "online" : feeds?.mediamtx === "online" ? "warning" : "critical"}
              label={
                anyLive
                  ? "Video arriving"
                  : feeds?.mediamtx === "online"
                    ? "No video"
                    : "Server offline"
              }
            />
          }
        >
          <div className="space-y-4">
            <DroneAddress current={feeds?.droneUrl ?? ""} onSaved={loadFeeds} disabled={false} />
            <div className="rounded-xl border border-border/60 bg-background/40 p-3 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">No RTSP on your drone?</p>
              Most drone apps can push RTMP instead: set the app’s custom RTMP address to{" "}
              <code className="rounded bg-muted px-1 font-mono">rtmp://{host}:1935/push</code> (this
              computer’s LAN IP) and pick “Pushed stream” on the{" "}
              <Link to="/webcam" className="underline">
                Live page
              </Link>
              .
            </div>
            {feeds && (
              <ul className="space-y-1.5 text-sm">
                {feeds.feeds.map((f) => (
                  <li key={f.name} className="flex items-center justify-between gap-2">
                    <span>{f.label}</span>
                    <span
                      className={cn("text-xs", f.ready ? "text-success" : "text-muted-foreground")}
                    >
                      {f.ready
                        ? `live · ${f.readers} viewer${f.readers === 1 ? "" : "s"}`
                        : "no video"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>

        <Panel title="Mission defaults" subtitle="Used when a mission or image check starts">
          <div className="space-y-4">
            <form className="space-y-1.5" onSubmit={saveSearch}>
              <Label htmlFor="default-search">Default “look for” (all operators)</Label>
              <div className="flex gap-2">
                <Input
                  id="default-search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="rounded-xl"
                  maxLength={500}
                  placeholder="elephant, tiger, leopard"
                />
                <Button
                  type="submit"
                  variant="outline"
                  className="rounded-xl"
                  disabled={savingSearch || !search.trim() || search === savedSearch}
                >
                  <Save className="h-4 w-4" /> Save
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Comma separated. Admins only. YOLOE searches exactly these names.
              </p>
            </form>
            <div className="space-y-1.5">
              <Label htmlFor="scan-every">Scan interval (this device)</Label>
              <select
                id="scan-every"
                className={select}
                value={prefs.scanEvery}
                onChange={(e) => {
                  update({ scanEvery: Number(e.target.value) });
                  toast.success("Scan interval saved");
                }}
              >
                {INTERVALS.map((s) => (
                  <option key={s} value={s}>
                    Every {s} second{s > 1 ? "s" : ""}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                Shorter = faster warning but more load on the AI service.
              </p>
            </div>
          </div>
        </Panel>

        <Panel title="Alerts & notifications">
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 font-medium">
                  <Volume2 className="h-4 w-4" /> Siren on new alert
                </p>
                <p className="text-xs text-muted-foreground">
                  Plays in this browser on every page.
                </p>
              </div>
              <Switch
                checked={sound}
                onCheckedChange={toggleSound}
                aria-label="Siren on new alert"
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 font-medium">
                  <Bell className="h-4 w-4" /> Desktop notifications
                </p>
                <p className="text-xs text-muted-foreground">
                  {notifyPerm === "granted"
                    ? "Allowed — alerts pop up even when this tab is in the background."
                    : notifyPerm === "denied"
                      ? "Blocked — allow notifications in the browser’s site settings."
                      : notifyPerm === "unsupported"
                        ? "Not supported by this browser."
                        : "Not allowed yet."}
                </p>
              </div>
              {notifyPerm === "default" && (
                <Button size="sm" variant="outline" className="rounded-xl" onClick={askNotify}>
                  Allow
                </Button>
              )}
            </div>
            <div className="rounded-xl border border-border/60 bg-background/40 p-3">
              <p className="font-medium">Messages sent by the server</p>
              {channels ? (
                <>
                  <ul className="mt-2 grid grid-cols-3 gap-2 text-xs">
                    {(["sms", "whatsapp", "email"] as const).map((c) => (
                      <li
                        key={c}
                        className="rounded-lg border border-border/60 px-2 py-1.5 text-center"
                      >
                        <span className="block font-medium">
                          {c === "sms" ? "SMS" : c === "whatsapp" ? "WhatsApp" : "Email"}
                        </span>
                        <span className={channels[c] ? "text-success" : "text-muted-foreground"}>
                          {channels[c] ? "configured" : "off"}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-muted-foreground">
                    For {channels.minLevel} level and above, at most once per animal and camera
                    every {channels.cooldownMinutes} min. Phone numbers and keys are set in the
                    backend’s .env file.{" "}
                    <Link to="/alerts" className="underline">
                      Alert rules
                    </Link>
                  </p>
                </>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">Unavailable (backend offline).</p>
              )}
            </div>
          </div>
        </Panel>

        <Panel title="Display">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(
              [
                ["light", Sun, "Light"],
                ["dark", Moon, "Dark — for night patrols"],
              ] as const
            ).map(([theme, Icon, label]) => (
              <button
                key={theme}
                type="button"
                onClick={() => update({ theme })}
                aria-pressed={prefs.theme === theme}
                className={cn(
                  "flex items-center gap-2 rounded-xl border px-3 py-3 text-left text-sm transition-colors",
                  prefs.theme === theme
                    ? "border-primary bg-primary/10 font-medium"
                    : "border-border/60 hover:bg-muted/40",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" /> {label}
              </button>
            ))}
          </div>
        </Panel>

        <Panel title="System status" subtitle="Checked every 15 seconds" className="lg:col-span-2">
          <ul className="grid grid-cols-1 gap-2 text-sm md:grid-cols-2">
            {status.map(([label, ok, text]) => (
              <li
                key={label}
                className="flex items-center justify-between gap-3 rounded-xl border border-border/60 px-3 py-2"
              >
                <span className="flex items-center gap-2 font-medium">
                  <span
                    className={cn("h-2.5 w-2.5 rounded-full", ok ? "bg-success" : "bg-destructive")}
                  />
                  {label}
                </span>
                <span className="text-right text-xs text-muted-foreground">{text}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
