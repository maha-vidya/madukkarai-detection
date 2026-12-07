import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BellRing,
  Camera as CameraIcon,
  Film,
  Pause,
  Plane,
  Play,
  Save,
  ScanSearch,
  ShieldCheck,
  Siren,
  Square,
} from "lucide-react";
import { toast } from "sonner";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { UploadZone } from "@/components/ui-kit/UploadZone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  apiError,
  cameraApi,
  threatApi,
  streamApi,
  type Camera,
  type StreamFeed,
  type ThreatDetectResponse,
  type ThreatLevel,
} from "@/api/threat";
import { LevelBadge } from "@/components/threat/LevelBadge";
import { notifyAlertsChanged } from "@/components/threat/AlertWatcher";
import { drawDetections } from "@/lib/draw-detections";
import { connectWhep } from "@/lib/whep";
import { LEVEL_COLOR, countsText } from "@/lib/threat-ui";

export const Route = createFileRoute("/monitor")({
  head: () => ({
    meta: [
      { title: "Live & Video | Madukkarai Animal Threat Watch" },
      {
        name: "description",
        content:
          "Scan a live drone / camera feed or a recorded video for the animals you type, with alerts.",
      },
    ],
  }),
  component: MonitorPage,
});

type Source = "drone" | "live" | "file";
const INTERVALS = [1, 2, 5, 10] as const;
const MAX_FRAME_WIDTH = 1280; // frames are downscaled before upload
const NO_CAMERA = "";

interface Sighting {
  id: number;
  at: Date;
  videoTime: number | null; // seconds into the file (video source only)
  level: ThreatLevel;
  counts: Record<string, number>;
  merged: boolean;
}

interface FrameResult {
  data: ThreatDetectResponse;
  frameWidth: number; // width of the image sent (boxes are in these pixels)
  at: number;
}

/** Resolve once the video shows a frame; reject after `ms`. */
const waitForFrames = (v: HTMLVideoElement, ms: number) =>
  new Promise<void>((resolve, reject) => {
    if (v.readyState >= 2 && v.videoWidth) return resolve();
    const done = () => {
      window.clearTimeout(timer);
      v.removeEventListener("loadeddata", done);
      resolve();
    };
    const timer = window.setTimeout(() => {
      v.removeEventListener("loadeddata", done);
      reject(
        new Error("Connected, but no video arrived. Check the drone camera and UDP port 8189."),
      );
    }, ms);
    v.addEventListener("loadeddata", done);
  });

const fmtTime = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function MonitorPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const busyRef = useRef(false);

  const [source, setSource] = useState<Source>("drone");
  const [feed, setFeed] = useState<"drone" | "push">("drone");
  const [feeds, setFeeds] = useState<StreamFeed[]>([]);
  const [mediamtx, setMediamtx] = useState<"online" | "offline" | null>(null);
  const [droneUrl, setDroneUrl] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [file, setFile] = useState<{ url: string; name: string } | null>(null);

  const [classes, setClasses] = useState("");
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [cameraId, setCameraId] = useState(NO_CAMERA);
  const [every, setEvery] = useState<number>(2);
  const [scanning, setScanning] = useState(false);

  const [last, setLast] = useState<FrameResult | null>(null);
  const [frames, setFrames] = useState(0);
  const [log, setLog] = useState<Sighting[]>([]);

  // Latest values for the scan timer without restarting it.
  const opts = useRef({ classes, cameraId, source });
  opts.current = { classes, cameraId, source };

  useEffect(() => {
    cameraApi
      .list()
      .then(({ data }) => setCameras(data.cameras.filter((c) => c.active)))
      .catch(() => {});
    threatApi
      .getConfig()
      .then(({ data }) => setClasses((c) => c || data.defaultSearch))
      .catch(() => {});
  }, []);

  const listDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    const all = await navigator.mediaDevices.enumerateDevices();
    setDevices(all.filter((d) => d.kind === "videoinput"));
  }, []);

  useEffect(() => {
    void listDevices();
  }, [listDevices]);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    pcRef.current?.close();
    pcRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setStreaming(false);
  }, []);

  // Stop the camera when leaving the page.
  useEffect(() => stopStream, [stopStream]);
  useEffect(() => () => void (file && URL.revokeObjectURL(file.url)), [file]);

  const startStream = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast.error("Camera access needs HTTPS (or localhost) in a modern browser.");
      return;
    }
    try {
      stopStream();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: deviceId ? { deviceId: { exact: deviceId } } : true,
        audio: false,
      });
      streamRef.current = stream;
      const v = videoRef.current;
      if (v) {
        v.srcObject = stream;
        await v.play();
      }
      setStreaming(true);
      setLast(null);
      void listDevices(); // labels become visible after permission
    } catch (e) {
      const name = (e as { name?: string })?.name;
      toast.error(
        name === "NotAllowedError"
          ? "Camera permission was denied. Allow it in the browser's address bar."
          : name === "NotFoundError"
            ? "No camera or capture device found."
            : `Could not open the camera${name ? ` (${name})` : ""}.`,
      );
    }
  };

  const loadFeeds = useCallback(async () => {
    try {
      const { data } = await streamApi.feeds();
      setFeeds(data.feeds);
      setMediamtx(data.mediamtx);
      setDroneUrl(data.droneUrl);
    } catch {
      setMediamtx(null);
    }
  }, []);

  // Feed status (is video arriving?) while the Drone tab is open.
  useEffect(() => {
    if (source !== "drone") return;
    void loadFeeds();
    const id = window.setInterval(loadFeeds, 5000);
    return () => window.clearInterval(id);
  }, [source, loadFeeds]);

  const startDrone = async () => {
    setConnecting(true);
    try {
      stopStream();
      const { pc, stream } = await connectWhep(streamApi.whepUrl(feed), () => {
        setScanning(false);
        stopStream();
        setLast(null);
        toast.error("Drone video connection lost");
      });
      pcRef.current = pc;
      streamRef.current = stream;
      const v = videoRef.current;
      if (v) {
        v.srcObject = stream;
        void v.play().catch(() => {});
        await waitForFrames(v, 15000);
      }
      setStreaming(true);
      setLast(null);
    } catch (e) {
      stopStream();
      toast.error((e as Error).message || "Could not connect to the drone video");
    } finally {
      setConnecting(false);
    }
  };

  const switchSource = (s: Source) => {
    setScanning(false);
    setLast(null);
    stopStream();
    setSource(s);
  };

  const pickFile = (f: File) => {
    setScanning(false);
    setLast(null);
    setFile({ url: URL.createObjectURL(f), name: f.name });
  };

  /** Grab the current video frame as a JPEG file. */
  const grabFrame = async (): Promise<{ file: File; width: number } | null> => {
    const v = videoRef.current;
    if (!v || v.readyState < 2 || !v.videoWidth) return null;
    const scale = Math.min(1, MAX_FRAME_WIDTH / v.videoWidth);
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.85));
    return blob
      ? {
          file: new File([blob], `frame-${Date.now()}.jpg`, { type: "image/jpeg" }),
          width: c.width,
        }
      : null;
  };

  /** Send one frame. Returns false if scanning should stop. */
  const scanOnce = useCallback(async (): Promise<boolean> => {
    if (busyRef.current) return true;
    const v = videoRef.current;
    const { classes: cls, cameraId: cam, source: src } = opts.current;
    if (src === "file" && v && (v.paused || v.ended)) return true; // wait while paused
    busyRef.current = true;
    try {
      const frame = await grabFrame();
      if (!frame) return true;
      const videoTime = src === "file" && v ? v.currentTime : null;
      const { data } = await threatApi.detect(frame.file, {
        classes: cls,
        cameraId: cam || undefined,
        live: true,
      });
      setLast({ data, frameWidth: frame.width, at: Date.now() });
      setFrames((n) => n + 1);
      if (data.threat) {
        const t = data.threat;
        setLog((l) =>
          [
            {
              id: Date.now(),
              at: new Date(),
              videoTime,
              level: t.level,
              counts: t.counts,
              merged: Boolean(data.merged),
            },
            ...l,
          ].slice(0, 200),
        );
        notifyAlertsChanged();
        if (!data.merged) {
          toast.error(`${t.level.toUpperCase()}: ${countsText(t.counts)}`, {
            description: videoTime != null ? `at ${fmtTime(videoTime)} in the video` : "Live feed",
          });
        }
      }
      return true;
    } catch (e) {
      toast.error(apiError(e, "Scanning stopped"));
      return false;
    } finally {
      busyRef.current = false;
    }
  }, []);

  // Scan timer.
  useEffect(() => {
    if (!scanning) return;
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      const ok = await scanOnce();
      if (!ok) setScanning(false);
    };
    void tick();
    const id = window.setInterval(tick, every * 1000);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, [scanning, every, scanOnce]);

  // Draw the latest boxes over the video (also on resize).
  useEffect(() => {
    const draw = () => {
      const v = videoRef.current;
      const c = overlayRef.current;
      const ctx = c?.getContext("2d");
      if (!v || !c || !ctx) return;
      c.width = v.clientWidth;
      c.height = v.clientHeight;
      ctx.clearRect(0, 0, c.width, c.height);
      if (!last) return;
      drawDetections(ctx, last.data.detections, {
        scale: v.clientWidth / last.frameWidth,
        unit: Math.max(1.5, v.clientWidth / 500),
      });
    };
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, [last]);

  const ready = source === "file" ? Boolean(file) : streaming;
  const threat = last?.data.threat ?? null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Live & Video"
        description="Scan a live drone / camera feed or a recorded video every few seconds. Threat animals raise an alert; repeat sightings are added to the same alert."
      />

      <Panel>
        <div className="grid gap-4 lg:grid-cols-[1fr_auto_auto] lg:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="classes">Look for (comma separated)</Label>
            <Input
              id="classes"
              value={classes}
              onChange={(e) => setClasses(e.target.value)}
              placeholder="e.g. elephant, tiger, leopard"
              className="rounded-xl"
              maxLength={500}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="camera" className="block">
              Camera / location
            </Label>
            <select
              id="camera"
              value={cameraId}
              onChange={(e) => setCameraId(e.target.value)}
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm lg:w-56"
            >
              <option value={NO_CAMERA}>No camera (no map pin)</option>
              {cameras.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="every" className="block">
              Scan every
            </Label>
            <select
              id="every"
              value={every}
              onChange={(e) => setEvery(Number(e.target.value))}
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm lg:w-32"
            >
              {INTERVALS.map((s) => (
                <option key={s} value={s}>
                  {s} second{s > 1 ? "s" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Panel>

      <div className="grid gap-3 xl:grid-cols-[2fr_1fr]">
        <Panel
          title={
            <Tabs value={source} onValueChange={(v) => switchSource(v as Source)}>
              <TabsList className="h-auto flex-wrap justify-start rounded-xl">
                <TabsTrigger value="drone">
                  <Plane className="mr-1.5 h-4 w-4" /> Drone
                </TabsTrigger>
                <TabsTrigger value="live">
                  <CameraIcon className="mr-1.5 h-4 w-4" /> Webcam
                </TabsTrigger>
                <TabsTrigger value="file">
                  <Film className="mr-1.5 h-4 w-4" /> Video file
                </TabsTrigger>
              </TabsList>
            </Tabs>
          }
          actions={
            <>
              <Button
                className="rounded-xl"
                variant={scanning ? "destructive" : "default"}
                disabled={!ready}
                onClick={() => setScanning((s) => !s)}
              >
                {scanning ? <Pause className="h-4 w-4" /> : <ScanSearch className="h-4 w-4" />}
                {scanning ? "Stop scanning" : "Start scanning"}
              </Button>
            </>
          }
        >
          {source === "live" && (
            <div className="mb-3 flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1 space-y-1.5">
                <Label htmlFor="device">
                  Video input (webcam, or HDMI/USB capture of the drone feed)
                </Label>
                <select
                  id="device"
                  value={deviceId}
                  onChange={(e) => setDeviceId(e.target.value)}
                  disabled={streaming}
                  className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                >
                  <option value="">Default camera</option>
                  {devices.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Camera ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
              {streaming ? (
                <Button
                  variant="outline"
                  className="rounded-xl"
                  onClick={() => {
                    setScanning(false);
                    stopStream();
                    setLast(null);
                  }}
                >
                  <Square className="h-4 w-4" /> Stop camera
                </Button>
              ) : (
                <Button variant="outline" className="rounded-xl" onClick={startStream}>
                  <Play className="h-4 w-4" /> Start camera
                </Button>
              )}
            </div>
          )}

          {source === "drone" && (
            <div className="mb-3 space-y-3">
              {mediamtx === "offline" && (
                <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  The video server (MediaMTX) is not running. Start it — see README, “Drone video”.
                </p>
              )}
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Label htmlFor="feed" className="block">
                    Feed
                  </Label>
                  <select
                    id="feed"
                    value={feed}
                    onChange={(e) => setFeed(e.target.value as "drone" | "push")}
                    disabled={streaming || connecting}
                    className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                  >
                    {feeds.map((f) => (
                      <option key={f.name} value={f.name}>
                        {f.label}
                        {f.ready ? " — video arriving" : ""}
                      </option>
                    ))}
                  </select>
                </div>
                {streaming ? (
                  <Button
                    variant="outline"
                    className="rounded-xl"
                    onClick={() => {
                      setScanning(false);
                      stopStream();
                      setLast(null);
                    }}
                  >
                    <Square className="h-4 w-4" /> Disconnect
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    className="rounded-xl"
                    onClick={startDrone}
                    disabled={connecting || mediamtx === "offline"}
                  >
                    <Play className="h-4 w-4" /> {connecting ? "Connecting…" : "Connect"}
                  </Button>
                )}
              </div>
              {feed === "drone" ? (
                <DroneAddress current={droneUrl} onSaved={loadFeeds} disabled={streaming} />
              ) : (
                <p className="text-xs text-muted-foreground">
                  In the drone app’s RTMP live-stream setting, enter{" "}
                  <code className="rounded bg-muted px-1 py-0.5 font-mono">
                    rtmp://
                    {typeof window === "undefined" ? "<this-computer>" : window.location.hostname}
                    :1935/push
                  </code>{" "}
                  (use this computer’s LAN IP), start streaming, then press Connect.
                </p>
              )}
            </div>
          )}

          {source === "file" && !file && (
            <UploadZone accept="video/*" hint="MP4, WEBM or MOV from the drone" onFile={pickFile} />
          )}

          <div
            className={
              source === "file" && !file ? "hidden" : "relative overflow-hidden rounded-xl bg-black"
            }
          >
            <video
              ref={videoRef}
              src={source === "file" ? file?.url : undefined}
              controls={source === "file"}
              muted
              playsInline
              onLoadedMetadata={() => setLast(null)}
              onSeeked={() => setLast(null)}
              className="block h-auto w-full"
            />
            <canvas ref={overlayRef} className="pointer-events-none absolute top-0 left-0" />
            {source !== "file" && !streaming && (
              <div className="absolute inset-0 grid min-h-48 place-items-center text-sm text-white/70">
                {source === "drone"
                  ? connecting
                    ? "Connecting to the drone video…"
                    : "Not connected — press “Connect”"
                  : "Camera off — press “Start camera”"}
              </div>
            )}
          </div>

          {source === "file" && file && (
            <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="truncate">
                {file.name} — press play; frames are scanned while it plays.
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setScanning(false);
                  setFile(null);
                  setLast(null);
                }}
              >
                Change video
              </Button>
            </div>
          )}
        </Panel>

        <div className="space-y-3">
          <Panel>
            {threat ? (
              <div
                className="flex items-center gap-3 rounded-xl p-3 text-white"
                style={{ background: LEVEL_COLOR[threat.level] }}
              >
                <Siren className="h-6 w-6 shrink-0 animate-pulse" />
                <div>
                  <p className="text-xs font-bold tracking-widest uppercase">
                    {threat.level} threat in view
                  </p>
                  <p className="text-lg font-semibold">{countsText(threat.counts)}</p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-xl border border-success/30 bg-success/10 p-3 text-success">
                <ShieldCheck className="h-6 w-6" />
                <div>
                  <p className="font-semibold">
                    {scanning ? "No threat in the last frame" : "Not scanning"}
                  </p>
                  <p className="text-xs opacity-80">
                    {frames} frame{frames === 1 ? "" : "s"} scanned
                    {last ? ` · engine ${last.data.engine}` : ""}
                  </p>
                </div>
              </div>
            )}
            <Button asChild variant="outline" className="mt-3 w-full rounded-xl">
              <Link to="/alerts">
                <BellRing className="h-4 w-4" /> Open alert log
              </Link>
            </Button>
          </Panel>

          <Panel title="Sightings" subtitle={log.length ? `${log.length} this session` : undefined}>
            {log.length ? (
              <ul className="max-h-[420px] space-y-2 overflow-y-auto text-sm">
                {log.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      disabled={s.videoTime == null}
                      onClick={() => {
                        const v = videoRef.current;
                        if (v && s.videoTime != null) v.currentTime = s.videoTime;
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-border/60 px-3 py-2 text-left enabled:hover:bg-accent/10"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <LevelBadge level={s.level} />
                        <span className="truncate">{countsText(s.counts)}</span>
                      </span>
                      <span className="shrink-0 font-mono text-xs text-muted-foreground">
                        {s.videoTime != null
                          ? `▶ ${fmtTime(s.videoTime)}`
                          : s.at.toLocaleTimeString()}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                Threat sightings appear here. In a video, click one to jump to it.
              </p>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

/** The drone / gimbal camera's RTSP address (saved on the server, admin only). */
function DroneAddress({
  current,
  onSaved,
  disabled,
}: {
  current: string;
  onSaved: () => void;
  disabled: boolean;
}) {
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await streamApi.setDroneUrl(value);
      toast.success(data.droneUrl ? "Drone camera address saved" : "Drone camera address cleared");
      if (data.warning) toast.warning(data.warning);
      setValue("");
      onSaved();
    } catch (err) {
      toast.error(apiError(err, "Could not save the address"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-1.5">
      <Label htmlFor="drone-url" className="block">
        Drone camera address{" "}
        <span className="font-normal text-muted-foreground">
          {current ? `— now ${current}` : "— not set"}
        </span>
      </Label>
      <div className="flex gap-2">
        <Input
          id="drone-url"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="rtsp://192.168.144.25:8554/main.264"
          className="rounded-xl font-mono text-xs"
          disabled={disabled}
        />
        <Button
          type="submit"
          variant="outline"
          className="rounded-xl"
          disabled={disabled || saving || !value.trim()}
        >
          <Save className="h-4 w-4" /> Save
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground">
        The RTSP address from the drone / gimbal camera’s manual. The computer must be on the
        drone’s network (e.g. the controller’s Wi-Fi or Ethernet).
      </p>
    </form>
  );
}
