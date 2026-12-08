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
import { streamApi, type StreamFeed } from "@/api/threat";
import { DroneAddress } from "@/components/threat/DroneAddress";
import { SOUND_CHANGED, SOUND_KEY } from "@/components/threat/AlertWatcher";
import { readPrefs, savePrefs, type Prefs } from "@/lib/prefs";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings | Madukkarai Animal Threat Watch" },
      {
        name: "description",
        content: "Drone camera, alert sound, notifications and display.",
      },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const [prefs, setPrefs] = useState<Prefs>(readPrefs);

  const [feeds, setFeeds] = useState<{
    mediamtx: "online" | "offline";
    feeds: StreamFeed[];
    droneUrl: string;
  } | null>(null);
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
    setSound(localStorage.getItem(SOUND_KEY) !== "off");
    setNotifyPerm("Notification" in window ? Notification.permission : "unsupported");
  }, [loadFeeds]);

  const update = (p: Partial<Prefs>) => setPrefs(savePrefs(p));

  const toggleSound = (on: boolean) => {
    setSound(on);
    localStorage.setItem(SOUND_KEY, on ? "on" : "off");
    window.dispatchEvent(new Event(SOUND_CHANGED));
  };

  const askNotify = async () => {
    if (!("Notification" in window)) return;
    setNotifyPerm(await Notification.requestPermission());
  };

  const anyLive = Boolean(feeds?.feeds.some((f) => f.ready));

  const host = typeof window === "undefined" ? "this-pc" : window.location.hostname;

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title="Settings"
        description="Drone camera, alert sound, notifications and display for this console. Alert rules live on the Alert Rules page; system status is in the top bar."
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

        <Panel title="Alert sound & notifications" subtitle="For this browser">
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
            <p className="text-xs text-muted-foreground">
              SMS, WhatsApp and email alerts are sent by the server — see{" "}
              <Link to="/alerts" className="underline">
                Alert Rules
              </Link>
              .
            </p>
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
      </div>
    </div>
  );
}
