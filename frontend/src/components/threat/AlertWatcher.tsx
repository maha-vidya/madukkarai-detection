import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { BellRing, CheckCheck, Siren, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { alertApi, apiError, type ThreatAlert } from "@/api/threat";
import { LEVEL_COLOR, countsText, timeAgo } from "@/lib/threat-ui";
import { levelRank } from "./level-rank";
import { playSiren, unlockAudio } from "./siren";
import { Button } from "@/components/ui/button";

const POLL_MS = 10000;
export const SOUND_KEY = "threat.sound";
export const SOUND_CHANGED = "threat-sound-changed";

/** Let pages refresh immediately after they change alerts. */
export const ALERTS_CHANGED = "threat-alerts-changed";
export const notifyAlertsChanged = () => window.dispatchEvent(new Event(ALERTS_CHANGED));

/**
 * Global alarm: polls active alerts, shows a banner on every page, and plays
 * a siren + desktop notification for alerts that arrive while it is open.
 */
export function AlertWatcher() {
  const [active, setActive] = useState<ThreatAlert[]>([]);
  const [sound, setSound] = useState(true);
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    const readSound = () => setSound(localStorage.getItem(SOUND_KEY) !== "off");
    readSound();
    window.addEventListener(SOUND_CHANGED, readSound);
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener(SOUND_CHANGED, readSound);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  const soundRef = useRef(sound);
  soundRef.current = sound;

  const poll = useCallback(async () => {
    try {
      const { data } = await alertApi.list({ status: "active", limit: 50 });
      const alerts = data.alerts;
      // First load: alerts that already existed are shown, not re-announced.
      if (seen.current === null) {
        seen.current = new Set(alerts.map((a) => a.id));
      } else {
        const fresh = alerts.filter((a) => !seen.current!.has(a.id));
        fresh.forEach((a) => seen.current!.add(a.id));
        if (fresh.length) announce(fresh, soundRef.current);
      }
      setActive(alerts);
    } catch {
      /* backend offline: the navbar badge already shows it */
    }
  }, []);

  useEffect(() => {
    void poll();
    const id = setInterval(poll, POLL_MS);
    window.addEventListener(ALERTS_CHANGED, poll);
    return () => {
      clearInterval(id);
      window.removeEventListener(ALERTS_CHANGED, poll);
    };
  }, [poll]);

  const toggleSound = () => {
    unlockAudio();
    const next = !sound;
    setSound(next);
    localStorage.setItem(SOUND_KEY, next ? "on" : "off");
    if (next && "Notification" in window && Notification.permission === "default") {
      void Notification.requestPermission();
    }
  };

  const ackAll = async () => {
    try {
      const { data } = await alertApi.acknowledgeAll();
      toast.success(`${data.acknowledged} alert(s) acknowledged`);
      void poll();
      notifyAlertsChanged();
    } catch (e) {
      toast.error(apiError(e, "Could not acknowledge alerts"));
    }
  };

  const top = [...active].sort((a, b) => levelRank(b.level) - levelRank(a.level))[0];

  return (
    <AnimatePresence>
      {top && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="overflow-hidden"
          role="alert"
        >
          <div
            className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-white sm:px-6 lg:px-8"
            style={{ background: LEVEL_COLOR[top.level] }}
          >
            <Siren className="h-5 w-5 shrink-0 animate-pulse" />
            <div className="min-w-[14rem] flex-1 text-sm">
              <span className="font-bold uppercase tracking-wide">
                {active.length} active alert{active.length > 1 ? "s" : ""}
              </span>
              <span className="mx-2 opacity-70">·</span>
              <span className="font-semibold">{countsText(top.counts)}</span>
              <span className="opacity-90"> at {top.cameraName || "unknown camera"}</span>
              <span className="opacity-75"> · {timeAgo(top.createdAt)}</span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                className="h-8 rounded-lg bg-white/15 text-white hover:bg-white/25"
                onClick={toggleSound}
                title={sound ? "Mute siren" : "Unmute siren"}
              >
                {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </Button>
              <Button size="sm" variant="secondary" className="h-8 rounded-lg" asChild>
                <Link to="/alerts" search={{ tab: "log" }}>
                  <BellRing className="h-4 w-4" /> View
                </Link>
              </Button>
              <Button
                size="sm"
                variant="secondary"
                className="h-8 rounded-lg bg-white/15 text-white hover:bg-white/25"
                onClick={ackAll}
              >
                <CheckCheck className="h-4 w-4" /> Acknowledge all
              </Button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function announce(fresh: ThreatAlert[], sound: boolean) {
  const worst = [...fresh].sort((a, b) => levelRank(b.level) - levelRank(a.level))[0];
  const urgent = worst.level === "critical" || worst.level === "high";
  const title = `${worst.level.toUpperCase()}: ${worst.primaryLabel} detected`;
  const body = `${countsText(worst.counts)} at ${worst.cameraName || "unknown camera"}`;

  if (sound) playSiren(urgent);
  toast.error(title, { description: body, duration: urgent ? 20000 : 8000 });
  if (
    "Notification" in window &&
    Notification.permission === "granted" &&
    document.visibilityState !== "visible"
  ) {
    new Notification(title, { body, tag: worst.id, requireInteraction: urgent });
  }
}
