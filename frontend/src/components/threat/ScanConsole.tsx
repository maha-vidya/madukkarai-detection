import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  Ban,
  Camera as CameraIcon,
  Download,
  FileText,
  Maximize,
  Plane,
  Play,
  Radar,
  Search,
  ShieldCheck,
  Siren,
  Square,
  Trash2,
  Video as VideoIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { UploadZone } from "@/components/ui-kit/UploadZone";
import { StatusBadge } from "@/components/ui-kit/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  apiError,
  cameraApi,
  missionApi,
  notifyMissionsChanged,
  threatApi,
  streamApi,
  type Camera,
  type ClassifiedDetection,
  type Mission,
  type StreamFeed,
  type ThreatDetectResponse,
  type ThreatDef,
  type ThreatLevel,
} from "@/api/threat";
import { LevelBadge } from "@/components/threat/LevelBadge";
import { notifyAlertsChanged } from "@/components/threat/AlertWatcher";
import { drawDetections } from "@/lib/draw-detections";
import { connectWhep } from "@/lib/whep";
import { LEVEL_COLOR, NEUTRAL_COLOR, countsText } from "@/lib/threat-ui";
import { downloadCsv } from "@/lib/csv";
import { readPrefs, savePrefs } from "@/lib/prefs";

/** drone = MediaMTX WebRTC, live = webcam / capture card, file = video file. */
export type Source = "drone" | "live" | "file";
const INTERVALS = [1, 2, 5, 10] as const;
const MAX_FRAME_WIDTH = 1280; // frames are downscaled before upload
const NO_CAMERA = "";
const MAX_ROWS = 2000;

const MISSION_SOURCE = { drone: "drone", live: "webcam", file: "video" } as const;

interface DetRow {
  id: string;
  at: Date;
  videoTime: number | null; // seconds into the file (video source only)
  className: string;
  confidence: number;
  bbox: number[];
  level: ThreatLevel | null;
  label: string | null;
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

/* ---------- video coverage ---------- */

type EndReason = "operator" | "ended" | "changed" | "unmount" | "error";
interface Coverage {
  duration: number;
  /** One flag per second of video: 1 when it played while the mission was live. */
  marks: Uint8Array;
  /** Last playback position seen (null right after a seek). */
  prev: number | null;
}
interface CoverageView {
  duration: number;
  covered: number;
  at: number;
}
/** A jump larger than this between two timeupdates is a seek, not playback. */
const MAX_STEP = 1.5;

const emptyCoverage = (duration: number): Coverage => {
  const d = Number.isFinite(duration) && duration > 0 ? duration : 0;
  return { duration: d, marks: new Uint8Array(Math.ceil(d)), prev: null };
};

function markPlayed(c: Coverage, t: number) {
  if (!c.duration || !Number.isFinite(t)) return;
  const prev = c.prev;
  c.prev = t;
  if (prev == null || t <= prev || t - prev > MAX_STEP) return;
  const last = Math.min(c.marks.length - 1, Math.ceil(t) - 1);
  for (let i = Math.floor(prev); i <= last; i++) c.marks[i] = 1;
}

const coveredSeconds = (c: Coverage) =>
  Math.min(
    c.duration,
    c.marks.reduce((n, m) => n + m, 0),
  );

/** Seconds jumped over: unscanned seconds before the furthest point reached. */
function skippedSeconds(c: Coverage) {
  const furthest = c.marks.lastIndexOf(1);
  let n = 0;
  for (let i = 0; i < furthest; i++) if (!c.marks[i]) n++;
  return n;
}

const isCovered = (c: Coverage) =>
  c.duration > 0 && coveredSeconds(c) >= c.duration - 1.5 && skippedSeconds(c) < 1;

const coverageReport = (c: Coverage) => ({
  mediaDuration: Math.round(c.duration * 10) / 10,
  coveredSeconds: coveredSeconds(c),
  skippedSeconds: skippedSeconds(c),
});

function announceVideoResult(
  m: Pick<Mission, "completed" | "coveredSeconds" | "mediaDuration">,
  why: EndReason,
) {
  if (m.completed) {
    toast.success("Video analysis complete", {
      description: `The whole video (${fmtTime(m.mediaDuration ?? 0)}) was scanned.`,
    });
    return;
  }
  const what = `Only ${fmtTime(m.coveredSeconds ?? 0)} of ${fmtTime(m.mediaDuration ?? 0)} was scanned`;
  const lead =
    why === "unmount"
      ? "You left the page"
      : why === "changed"
        ? "The video was changed"
        : why === "error"
          ? "Scanning stopped on an error"
          : why === "ended"
            ? "Parts of the video were skipped"
            : "Mission ended early";
  toast.warning("Video analysis NOT completed", {
    description: `${lead}. ${what} — the mission is saved as incomplete.`,
    duration: 12000,
  });
}

function VideoProgress({
  coverage,
  scanning,
  completed,
}: {
  coverage: CoverageView;
  scanning: boolean;
  completed: boolean | null;
}) {
  const pct = coverage.duration ? Math.min(100, (coverage.covered / coverage.duration) * 100) : 0;
  const tone =
    completed === true ? "bg-success" : completed === false ? "bg-warning" : "bg-primary";
  return (
    <div className="mt-3 rounded-xl border border-border/60 bg-background/40 px-3 py-2.5">
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="text-muted-foreground">
          {completed === true
            ? "Video analysis complete"
            : completed === false
              ? "Video analysis not completed"
              : scanning
                ? "Video analysed so far"
                : "Video coverage"}
        </span>
        <span className="font-mono">
          {fmtTime(coverage.covered)} / {fmtTime(coverage.duration)} · {Math.round(pct)}%
        </span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label="Video analysed"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`h-full rounded-full transition-[width] ${tone}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export const fmtTime = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * The scanning console behind "Live Drone / Webcam" and "Video Detection":
 * feed on the left, last result + settings on the right, and every object
 * found in this mission underneath. Start scanning = start a mission; each
 * scanned frame is counted on it and its alerts appear in the Mission Report.
 */
export function ScanConsole({
  sources,
  title,
  description,
}: {
  sources: Source[];
  title: string;
  description: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const busyRef = useRef(false);

  const [source, setSource] = useState<Source>(sources[0]);
  const [feed, setFeed] = useState<"drone" | "push">("drone");
  const [feeds, setFeeds] = useState<StreamFeed[]>([]);
  const [mediamtx, setMediamtx] = useState<"online" | "offline" | null>(null);
  const [droneUrl, setDroneUrl] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [file, setFile] = useState<{ url: string; name: string } | null>(null);

  const [threats, setThreats] = useState<ThreatDef[]>([]);
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [cameraId, setCameraId] = useState(NO_CAMERA);
  const [every, setEvery] = useState<number>(() => readPrefs().scanEvery);
  const [scanning, setScanning] = useState(false);
  const [mission, setMission] = useState<Mission | null>(null);
  const [starting, setStarting] = useState(false);

  const [last, setLast] = useState<FrameResult | null>(null);
  const [frames, setFrames] = useState(0);
  const [alertsRaised, setAlertsRaised] = useState(0);
  const [rows, setRows] = useState<DetRow[]>([]);

  // Latest values for the scan timer without restarting it.
  const opts = useRef({ cameraId, source, missionId: "" });
  opts.current = { cameraId, source, missionId: mission?.id ?? "" };

  useEffect(() => {
    cameraApi
      .list()
      .then(({ data }) => setCameras(data.cameras.filter((c) => c.active)))
      .catch(() => {});
    threatApi
      .getConfig()
      .then(({ data }) => setThreats(data.config.threats.filter((t) => t.enabled !== false)))
      .catch(() => {});
  }, []);

  const listDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    const all = await navigator.mediaDevices.enumerateDevices();
    setDevices(all.filter((d) => d.kind === "videoinput"));
  }, []);

  useEffect(() => {
    if (sources.includes("live")) void listDevices();
  }, [listDevices, sources]);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    pcRef.current?.close();
    pcRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setStreaming(false);
  }, []);

  /*
   * Video coverage: which seconds of the video actually played while the
   * mission was live. A mission over a video file is only "complete" when
   * every second was scanned; otherwise the operator is told it was not.
   */
  const coverRef = useRef<Coverage>(emptyCoverage(0));
  const [coverage, setCoverage] = useState<CoverageView>({ duration: 0, covered: 0, at: 0 });
  const syncCoverage = useCallback(() => {
    const c = coverRef.current;
    const v = videoRef.current;
    setCoverage({ duration: c.duration, covered: coveredSeconds(c), at: v?.currentTime ?? 0 });
  }, []);

  /** End the running mission (scan stopped, feed lost, page left). */
  // The mission being scanned right now (set on start, cleared on end; never re-set from state).
  const missionRef = useRef<Mission | null>(null);
  const endMission = useCallback(async (why: EndReason = "operator") => {
    const m = missionRef.current;
    missionRef.current = null;
    setScanning(false);
    if (!m) return;
    const isVideo = m.source === "video";
    const cov = isVideo ? coverageReport(coverRef.current) : undefined;
    // Stop the video too, so it is obvious that nothing more is being scanned.
    if (isVideo && why !== "unmount") videoRef.current?.pause();
    try {
      const { data } = await missionApi.end(m.id, cov);
      if (why !== "unmount") setMission(data.mission);
      if (isVideo) announceVideoResult(data.mission, why);
    } catch {
      /* it still shows as active in the report; harmless */
      if (isVideo && cov) announceVideoResult({ ...m, ...cov, completed: false }, why);
    }
    notifyMissionsChanged();
  }, []);

  // Leaving the page: stop the camera and close the mission.
  useEffect(
    () => () => {
      stopStream();
      void endMission("unmount");
    },
    [stopStream, endMission],
  );

  // Closing the tab or reloading in the middle of a video scan loses the rest.
  useEffect(() => {
    if (!scanning || source !== "file") return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [scanning, source]);

  // The video is fully played or the operator asked to end early.
  const [confirmEnd, setConfirmEnd] = useState(false);
  const requestEnd = () => {
    if (source === "file" && !isCovered(coverRef.current)) setConfirmEnd(true);
    else void endMission("operator");
  };

  const onTimeUpdate = () => {
    const v = videoRef.current;
    if (!v || source !== "file") return;
    if (missionRef.current && !v.seeking) markPlayed(coverRef.current, v.currentTime);
    else coverRef.current.prev = null;
    syncCoverage();
  };

  const onVideoEnded = async () => {
    if (source !== "file" || !missionRef.current) return;
    const v = videoRef.current;
    if (v) markPlayed(coverRef.current, v.duration);
    syncCoverage();
    // The final stretch may not have had a frame yet: scan the last one.
    await scanOnce(true);
    void endMission("ended");
  };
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
        void endMission();
        stopStream();
        setLast(null);
        toast.error("Drone video connection lost — mission ended");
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

  const stopFeed = () => {
    void endMission();
    stopStream();
    setLast(null);
  };

  const switchSource = (s: Source) => {
    void endMission("changed");
    setLast(null);
    stopStream();
    setSource(s);
  };

  const pickFile = (f: File) => {
    void endMission("changed");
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
  const scanOnce = useCallback(async (final = false): Promise<boolean> => {
    if (busyRef.current && !final) return true;
    const v = videoRef.current;
    const { cameraId: cam, source: src, missionId } = opts.current;
    if (!missionId) return false;
    if (!final && src === "file" && v && (v.paused || v.ended)) return true; // wait while paused
    busyRef.current = true;
    try {
      const frame = await grabFrame();
      if (!frame) return true;
      const videoTime = src === "file" && v ? v.currentTime : null;
      const { data } = await threatApi.detect(frame.file, {
        cameraId: cam || undefined,
        live: true,
        missionId,
      });
      const at = new Date();
      setLast({ data, frameWidth: frame.width, at: at.getTime() });
      setFrames((n) => n + 1);
      if (data.detections.length) {
        setRows((r) =>
          [
            ...data.detections.map((d: ClassifiedDetection, i) => ({
              id: `${at.getTime()}-${i}`,
              at,
              videoTime,
              className: d.className,
              confidence: d.confidence,
              bbox: d.bbox,
              level: d.level,
              label: d.threatLabel,
            })),
            ...r,
          ].slice(0, MAX_ROWS),
        );
      }
      if (data.threat) {
        const t = data.threat;
        notifyAlertsChanged();
        if (!data.merged) {
          setAlertsRaised((n) => n + 1);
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
      if (!ok && !stopped) void endMission("error");
    };
    void tick();
    const id = window.setInterval(tick, every * 1000);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, [scanning, every, scanOnce, endMission]);

  const startMission = async () => {
    setStarting(true);
    try {
      const cam = cameras.find((c) => c._id === cameraId);
      const { data } = await missionApi.start({
        source: MISSION_SOURCE[source],
        cameraId: cameraId || undefined,
        mediaName: source === "file" ? file?.name : source === "live" ? undefined : feed,
        name: undefined,
      });
      if (source === "file") {
        const v = videoRef.current;
        coverRef.current = emptyCoverage(v?.duration ?? 0);
        if (v) {
          if (v.ended) v.currentTime = 0;
          coverRef.current.prev = v.currentTime;
          void v.play().catch(() => {});
        }
        syncCoverage();
      }
      missionRef.current = data.mission;
      setMission(data.mission);
      setFrames(0);
      setAlertsRaised(0);
      setRows([]);
      setLast(null);
      setScanning(true);
      notifyMissionsChanged();
      toast.success("Mission started", { description: cam ? cam.name : data.mission.name });
    } catch (e) {
      toast.error(apiError(e, "Could not start the mission"));
    } finally {
      setStarting(false);
    }
  };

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
    document.addEventListener("fullscreenchange", draw);
    return () => {
      window.removeEventListener("resize", draw);
      document.removeEventListener("fullscreenchange", draw);
    };
  }, [last]);

  const ready = source === "file" ? Boolean(file) : streaming;
  const threat = last?.data.threat ?? null;
  const dets = last?.data.detections ?? [];
  const avgConf = dets.length ? dets.reduce((s, d) => s + d.confidence, 0) / dets.length : null;
  const inFrame = dets.reduce<Record<string, number>>((m, d) => {
    m[d.className] = (m[d.className] ?? 0) + 1;
    return m;
  }, {});

  const status = scanning
    ? { tone: "critical" as const, label: "Mission live" }
    : ready
      ? { tone: "online" as const, label: "Ready" }
      : { tone: "idle" as const, label: "Standby" };

  const feedSubtitle =
    source === "file"
      ? file
        ? file.name
        : "No video loaded"
      : streaming
        ? source === "drone"
          ? `Drone feed · ${feed === "drone" ? "RTSP camera" : "RTMP push"}`
          : "Webcam / capture device"
        : "No camera stream";

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title={title}
        description={description}
        actions={<StatusBadge tone={status.tone} label={status.label} pulse={scanning} />}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[2fr_1fr]">
        <Panel
          title={sources.length > 1 ? "Camera feed" : "Video"}
          subtitle={feedSubtitle}
          actions={
            mission && (
              <Button asChild size="sm" variant="ghost" className="rounded-xl">
                <Link to="/history/$missionId" params={{ missionId: mission.id }}>
                  <FileText className="h-4 w-4" /> Mission report
                </Link>
              </Button>
            )
          }
        >
          {source === "file" && !file && (
            <UploadZone accept="video/*" hint="MP4, WEBM or MOV from the drone" onFile={pickFile} />
          )}

          <div
            ref={boxRef}
            className={
              source === "file" && !file
                ? "hidden"
                : "relative grid min-h-56 place-items-center overflow-hidden rounded-xl border border-border/60 bg-black"
            }
          >
            <video
              ref={videoRef}
              src={source === "file" ? file?.url : undefined}
              controls={source === "file"}
              muted
              playsInline
              onLoadedMetadata={(e) => {
                setLast(null);
                coverRef.current = emptyCoverage(e.currentTarget.duration);
                syncCoverage();
              }}
              onSeeking={() => {
                coverRef.current.prev = null;
              }}
              onSeeked={() => setLast(null)}
              onTimeUpdate={onTimeUpdate}
              onPause={syncCoverage}
              onEnded={() => void onVideoEnded()}
              className="block h-auto max-h-[70vh] w-full"
            />
            <canvas ref={overlayRef} className="pointer-events-none absolute top-0 left-0" />
            {source !== "file" && !streaming && (
              <div className="absolute inset-0 grid place-items-center bg-[var(--gradient-surface)] text-center text-sm text-muted-foreground">
                <div className="space-y-2">
                  <Ban className="mx-auto h-8 w-8 opacity-60" />
                  <p>
                    {source === "drone"
                      ? connecting
                        ? "Connecting to the drone video…"
                        : "Drone offline — press Connect drone"
                      : "Camera offline — press Start camera"}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {source === "drone" &&
              (streaming ? (
                <Button variant="outline" className="rounded-xl" onClick={stopFeed}>
                  <Square className="h-4 w-4" /> Disconnect
                </Button>
              ) : (
                <Button
                  className="rounded-xl"
                  onClick={startDrone}
                  disabled={connecting || mediamtx === "offline"}
                >
                  <Plane className="h-4 w-4" /> {connecting ? "Connecting…" : "Connect drone"}
                </Button>
              ))}
            {source === "live" &&
              (streaming ? (
                <Button variant="outline" className="rounded-xl" onClick={stopFeed}>
                  <Square className="h-4 w-4" /> Stop camera
                </Button>
              ) : (
                <Button className="rounded-xl" onClick={startStream}>
                  <CameraIcon className="h-4 w-4" /> Start camera
                </Button>
              ))}
            {source === "file" && file && (
              <Button
                variant="outline"
                className="rounded-xl"
                onClick={() => {
                  void endMission("changed");
                  setFile(null);
                  setLast(null);
                }}
              >
                <VideoIcon className="h-4 w-4" /> Change video
              </Button>
            )}

            {scanning ? (
              <Button variant="destructive" className="rounded-xl" onClick={requestEnd}>
                <Square className="h-4 w-4" /> End mission
              </Button>
            ) : (
              <Button
                className="rounded-xl"
                variant={source === "file" ? "default" : "outline"}
                disabled={!ready || starting}
                onClick={startMission}
              >
                <Radar className="h-4 w-4" /> {starting ? "Starting…" : "Start mission"}
              </Button>
            )}

            <Button
              variant="outline"
              className="rounded-xl"
              disabled={!ready}
              onClick={() => void boxRef.current?.requestFullscreen?.()}
            >
              <Maximize className="h-4 w-4" /> Fullscreen
            </Button>
          </div>

          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/40 px-3 py-2.5">
            <div className="min-w-0">
              <p className="text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
                {scanning ? "Live" : "Status"}
              </p>
              <p className="truncate text-sm">
                {scanning
                  ? source === "file" && videoRef.current?.paused
                    ? `Paused at ${fmtTime(coverage.at)} — analysis not complete. Press play to continue.`
                    : `Scanning every ${every}s · ${frames} frame${frames === 1 ? "" : "s"} · ${alertsRaised} new alert${alertsRaised === 1 ? "" : "s"}`
                  : mission
                    ? mission.source === "video" && mission.completed === false
                      ? `Analysis NOT complete · ${fmtTime(mission.coveredSeconds ?? 0)} of ${fmtTime(mission.mediaDuration ?? 0)} scanned`
                      : mission.source === "video" && mission.completed
                        ? `Video analysis complete · ${frames} frames scanned`
                        : `Mission ended · ${frames} frames scanned`
                    : ready
                      ? source === "file"
                        ? "Press Start mission, then play the video."
                        : "Feed ready — press Start mission to scan."
                      : source === "file"
                        ? "Load a video to begin."
                        : "Camera stopped."}
              </p>
            </div>
            <span className="shrink-0 font-mono text-xs text-muted-foreground">
              {dets.length} in frame
            </span>
          </div>

          {source === "file" && file && coverage.duration > 0 && (scanning || mission) && (
            <VideoProgress
              coverage={coverage}
              scanning={scanning}
              completed={scanning ? null : (mission?.completed ?? null)}
            />
          )}

          <AlertDialog open={confirmEnd} onOpenChange={setConfirmEnd}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Video analysis not completed</AlertDialogTitle>
                <AlertDialogDescription>
                  Only {fmtTime(coverage.covered)} of {fmtTime(coverage.duration)} has been scanned.
                  Animals in the rest of the video will not be detected. End the mission anyway?
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep scanning</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={() => void endMission("operator")}
                >
                  End incomplete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </Panel>

        <div className="space-y-4">
          <Panel title="Detection Result">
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
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                {last ? (
                  <>
                    <ShieldCheck className="h-4 w-4 text-success" /> No threat in the last frame
                  </>
                ) : (
                  <>
                    <Ban className="h-4 w-4" /> Awaiting input
                  </>
                )}
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border/60 bg-background/40 p-3">
                <p className="text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
                  Objects
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold">{dets.length}</p>
              </div>
              <div className="rounded-xl border border-border/60 bg-background/40 p-3">
                <p className="text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
                  Avg confidence
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold">
                  {avgConf == null ? "—" : `${Math.round(avgConf * 100)}%`}
                </p>
              </div>
            </div>

            <p className="mt-4 text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
              Classes
            </p>
            {Object.keys(inFrame).length ? (
              <div className="mt-1 flex flex-wrap gap-1.5">
                {Object.entries(inFrame).map(([k, n]) => {
                  const d = dets.find((x) => x.className === k);
                  return (
                    <span
                      key={k}
                      className="rounded-full border px-2 py-0.5 text-xs"
                      style={{
                        borderColor: d?.level ? LEVEL_COLOR[d.level] : NEUTRAL_COLOR,
                        color: d?.level ? LEVEL_COLOR[d.level] : undefined,
                      }}
                    >
                      {n} {k}
                    </span>
                  );
                })}
              </div>
            ) : (
              <p className="mt-1 text-sm">Nothing detected.</p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
                  Source
                </p>
                <p className="truncate">
                  {source === "drone" ? "Drone" : source === "live" ? "Webcam" : "Video file"}
                </p>
              </div>
              <div>
                <p className="text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
                  Time
                </p>
                <p className="font-mono">{last ? new Date(last.at).toLocaleTimeString() : "—"}</p>
              </div>
            </div>
          </Panel>

          <Panel title={sources.length > 1 ? "Camera & detection settings" : "Detection settings"}>
            <div className="space-y-4">
              {sources.length > 1 && (
                <Tabs value={source} onValueChange={(v) => switchSource(v as Source)}>
                  <TabsList className="grid w-full grid-cols-2 rounded-xl">
                    {sources.includes("drone") && (
                      <TabsTrigger value="drone">
                        <Plane className="mr-1.5 h-4 w-4" /> Drone
                      </TabsTrigger>
                    )}
                    {sources.includes("live") && (
                      <TabsTrigger value="live">
                        <CameraIcon className="mr-1.5 h-4 w-4" /> Webcam
                      </TabsTrigger>
                    )}
                  </TabsList>
                </Tabs>
              )}

              {source === "drone" && (
                <div className="space-y-2">
                  {mediamtx === "offline" && (
                    <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                      The video server (MediaMTX) is not running. Start it — see README, “Drone
                      video”.
                    </p>
                  )}
                  <Label htmlFor="feed" className="block">
                    Drone feed
                  </Label>
                  <select
                    id="feed"
                    value={feed}
                    onChange={(e) => setFeed(e.target.value as "drone" | "push")}
                    disabled={streaming || connecting}
                    className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                  >
                    {(feeds.length
                      ? feeds
                      : [
                          { name: "drone", label: "Drone camera (RTSP)", ready: false },
                          { name: "push", label: "Pushed stream (RTMP)", ready: false },
                        ]
                    ).map((f) => (
                      <option key={f.name} value={f.name}>
                        {f.label}
                        {f.ready ? " — video arriving" : ""}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-muted-foreground">
                    {feed === "drone" ? (
                      <>
                        Camera address: {droneUrl || "not set"}.{" "}
                        <Link to="/settings" className="underline">
                          Change in Settings
                        </Link>
                      </>
                    ) : (
                      <>
                        In the drone app’s RTMP setting enter{" "}
                        <code className="rounded bg-muted px-1 font-mono">
                          rtmp://
                          {typeof window === "undefined" ? "this-pc" : window.location.hostname}
                          :1935/push
                        </code>{" "}
                        (this computer’s LAN IP), start streaming, then Connect drone.
                      </>
                    )}
                  </p>
                </div>
              )}

              {source === "live" && (
                <div className="space-y-1.5">
                  <Label htmlFor="device">Video input</Label>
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
                  <p className="text-xs text-muted-foreground">
                    Webcam, or an HDMI/USB capture card carrying the drone controller’s video.
                  </p>
                </div>
              )}

              <div className="space-y-1.5 border-t border-border/60 pt-4">
                <p className="text-sm font-medium">Detects only</p>
                <div className="flex flex-wrap gap-1.5">
                  {threats.map((t) => (
                    <span
                      key={t.key}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border/60 px-2.5 py-1 text-xs"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ background: LEVEL_COLOR[t.level] }}
                      />
                      {t.label}
                    </span>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="camera" className="block">
                    Camera / location
                  </Label>
                  <select
                    id="camera"
                    value={cameraId}
                    onChange={(e) => setCameraId(e.target.value)}
                    disabled={scanning}
                    className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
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
                    onChange={(e) =>
                      setEvery(savePrefs({ scanEvery: Number(e.target.value) }).scanEvery)
                    }
                    className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                  >
                    {INTERVALS.map((s) => (
                      <option key={s} value={s}>
                        {s} second{s > 1 ? "s" : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="border-t border-border/60 pt-3 text-xs text-muted-foreground">
                Which animals raise an alarm, and how loud:{" "}
                <Link to="/alerts" className="underline">
                  Configure alert rules
                </Link>
              </p>
            </div>
          </Panel>
        </div>
      </div>

      <DetectedObjects
        rows={rows}
        onClear={() => setRows([])}
        onSeek={(t) => {
          const v = videoRef.current;
          if (v) v.currentTime = t;
        }}
        missionName={mission?.name}
      />
    </div>
  );
}

function DetectedObjects({
  rows,
  onClear,
  onSeek,
  missionName,
}: {
  rows: DetRow[];
  onClear: () => void;
  onSeek: (t: number) => void;
  missionName?: string;
}) {
  const [q, setQ] = useState("");
  const [cls, setCls] = useState("");
  const [sort, setSort] = useState<"time" | "confidence">("time");

  const classes = useMemo(() => [...new Set(rows.map((r) => r.className))].sort(), [rows]);
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = rows.filter(
      (r) =>
        (!cls || r.className === cls) &&
        (!term || `${r.className} ${r.label ?? ""} ${r.level ?? ""}`.toLowerCase().includes(term)),
    );
    return sort === "confidence" ? [...list].sort((a, b) => b.confidence - a.confidence) : list;
  }, [rows, q, cls, sort]);

  const exportCsv = () =>
    downloadCsv(
      `${(missionName || "detections").replace(/[^\w-]+/g, "_").slice(0, 60)}.csv`,
      ["time", "video_time_s", "class", "confidence", "threat", "level", "x1", "y1", "x2", "y2"],
      shown.map((r) => [
        r.at.toISOString(),
        r.videoTime == null ? "" : r.videoTime.toFixed(1),
        r.className,
        r.confidence.toFixed(3),
        r.label ?? "",
        r.level ?? "",
        ...r.bbox.map((n) => Math.round(n)),
      ]),
    );

  return (
    <Panel
      title="Detected objects"
      subtitle={`${rows.length} detection${rows.length === 1 ? "" : "s"} this mission (all frames)`}
    >
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search class…"
            className="rounded-xl pl-9"
            aria-label="Search detected objects"
          />
        </div>
        <select
          value={cls}
          onChange={(e) => setCls(e.target.value)}
          className="h-10 rounded-xl border border-input bg-background px-3 text-sm"
          aria-label="Filter by class"
        >
          <option value="">All classes</option>
          {classes.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          className="rounded-xl"
          onClick={() => setSort((s) => (s === "time" ? "confidence" : "time"))}
        >
          <ArrowUpDown className="h-4 w-4" /> {sort === "time" ? "Newest ↓" : "Confidence ↓"}
        </Button>
        <Button
          variant="outline"
          className="rounded-xl"
          disabled={!shown.length}
          onClick={exportCsv}
        >
          <Download className="h-4 w-4" /> Export
        </Button>
        <Button
          variant="outline"
          className="rounded-xl text-destructive"
          disabled={!rows.length}
          onClick={onClear}
        >
          <Trash2 className="h-4 w-4" /> Clear
        </Button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border/60">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-muted/40 text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
            <tr>
              <th className="px-3 py-2.5 text-left font-medium">Class</th>
              <th className="px-3 py-2.5 text-left font-medium">Confidence</th>
              <th className="px-3 py-2.5 text-left font-medium">Time</th>
              <th className="px-3 py-2.5 text-left font-medium">Bounding box</th>
              <th className="px-3 py-2.5 text-left font-medium">Threat</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-10 text-center text-muted-foreground">
                  {rows.length
                    ? "No detections match the filter."
                    : "No detections yet — start the feed and press Start mission."}
                </td>
              </tr>
            ) : (
              shown.slice(0, 300).map((r) => (
                <tr key={r.id} className="border-t border-border/40">
                  <td className="px-3 py-2">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ background: r.level ? LEVEL_COLOR[r.level] : NEUTRAL_COLOR }}
                      />
                      {r.className}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono">{(r.confidence * 100).toFixed(1)}%</td>
                  <td className="px-3 py-2 font-mono text-xs">
                    {r.videoTime != null ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 underline"
                        onClick={() => onSeek(r.videoTime!)}
                      >
                        <Play className="h-3 w-3" /> {fmtTime(r.videoTime)}
                      </button>
                    ) : (
                      r.at.toLocaleTimeString()
                    )}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-muted-foreground">
                    {r.bbox.length === 4 ? r.bbox.map((n) => Math.round(n)).join(", ") : "—"}
                  </td>
                  <td className="px-3 py-2">
                    {r.level ? (
                      <span className="inline-flex items-center gap-2">
                        <LevelBadge level={r.level} />
                        <span className="text-xs">{r.label}</span>
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {shown.length > 300 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Showing the first 300 of {shown.length}. Export to get all of them.
        </p>
      )}
    </Panel>
  );
}
