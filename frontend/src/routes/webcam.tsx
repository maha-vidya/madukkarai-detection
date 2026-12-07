import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Circle,
  Download,
  Expand,
  ImageDown,
  Loader2,
  Pause,
  Play,
  RefreshCw,
} from "lucide-react";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { StatusBadge } from "@/components/ui-kit/StatusBadge";
import { DetectionTable } from "@/components/ui-kit/DetectionTable";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppStore } from "@/store/useAppStore";
import { toast } from "sonner";
import { detectImage } from "@/api/detection";

export const Route = createFileRoute("/webcam")({
  head: () => ({
    meta: [
      { title: "Live Webcam Detection | ASTROX AI" },
      {
        name: "description",
        content:
          "Run live YOLO11 webcam inference with confidence and IOU controls, overlays and real-time detection tables.",
      },
      { property: "og:title", content: "Live Webcam Detection | ASTROX AI" },
      {
        property: "og:description",
        content: "Live webcam YOLO11 inference with overlays, telemetry and detection export.",
      },
    ],
  }),
  component: WebcamPage,
});

/* --------------------------------------------------------------------- */
/*  Types                                                                 */
/* --------------------------------------------------------------------- */

interface Detection {
  id: string;
  className: string;
  confidence: number;
  bbox: number[]; // [x1, y1, x2, y2] in source video pixel coordinates
  color: string;
  time: string;
}

interface RawDetection {
  class: string;
  confidence: number;
  bbox: number[];
}

interface DetectApiResponse {
  data: {
    detections: RawDetection[];
    inference_time_ms?: number;
    inference_time?: number;
  };
}

/* --------------------------------------------------------------------- */
/*  Constants                                                             */
/* --------------------------------------------------------------------- */

const CLASS_COLORS: Record<string, string> = {
  drone: "#00FF00",
  person: "#2196F3",
  car: "#FF9800",
  truck: "#F44336",
  bus: "#9C27B0",
  motorcycle: "#FFC107",
  bicycle: "#00BCD4",
  dog: "#E91E63",
  cat: "#3F51B5",
  bird: "#8BC34A",
};
const DEFAULT_CLASS_COLOR = "#9E9E9E";

const RESOLUTION_PRESETS: Record<string, { width: number; height: number }> = {
  "720": { width: 1280, height: 720 },
  "1080": { width: 1920, height: 1080 },
  "1440": { width: 2560, height: 1440 },
};

const DETECTION_LOOP_DELAY_MS = 10; // yield between back-to-back inference attempts
const FPS_ROLLING_WINDOW = 30; // samples used for the moving-average inference FPS
const CAMERA_FPS_SAMPLE_MS = 1000;
const DASH = "--";

/* --------------------------------------------------------------------- */
/*  Pure helpers                                                          */
/* --------------------------------------------------------------------- */

function getClassColor(className: string | undefined): string {
  if (!className) return DEFAULT_CLASS_COLOR;
  return CLASS_COLORS[className.toLowerCase()] ?? DEFAULT_CLASS_COLOR;
}

/** Maps a source rectangle onto a container using CSS `object-fit: contain`
 *  math, so overlay coordinates always line up with the rendered video -
 *  including letterbox bars on resize, fullscreen, or aspect-ratio change. */
function computeContainRect(
  containerW: number,
  containerH: number,
  sourceW: number,
  sourceH: number,
) {
  if (!sourceW || !sourceH || !containerW || !containerH) {
    return { scale: 1, offsetX: 0, offsetY: 0, width: containerW, height: containerH };
  }
  const scale = Math.min(containerW / sourceW, containerH / sourceH);
  const width = sourceW * scale;
  const height = sourceH * scale;
  const offsetX = (containerW - width) / 2;
  const offsetY = (containerH - height) / 2;
  return { scale, offsetX, offsetY, width, height };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function getContrastTextColor(hex: string): string {
  const c = hex.replace("#", "");
  const r = parseInt(c.substring(0, 2), 16);
  const g = parseInt(c.substring(2, 4), 16);
  const b = parseInt(c.substring(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#000000" : "#FFFFFF";
}

function fmtMs(v: number | null | undefined) {
  return v == null || !Number.isFinite(v) ? DASH : `${v.toFixed(1)} ms`;
}
function fmtFps(v: number | null | undefined) {
  return v == null || !Number.isFinite(v) ? DASH : v.toFixed(1);
}

/* --------------------------------------------------------------------- */
/*  Component                                                             */
/* --------------------------------------------------------------------- */

function WebcamPage() {
  const {
    setCameraActive,
    detectionPaused,
    setDetectionPaused,
    detections,
    setDetections,
    clearDetections,
    cameraStatus,
    cameraError,
    setCameraStatus,
    backendStatus,
  } = useAppStore();

  /* ---------------- UI / inference-control state ---------------- */
  const [confidence, setConfidence] = useState(45);
  const [iou, setIou] = useState(50);
  const [boxes, setBoxes] = useState(true);
  const [labels, setLabels] = useState(true);
  const [showConf, setShowConf] = useState(true);
  const [nightMode, setNightMode] = useState(false);
  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);

  /* ---------------- camera / device state ---------------- */
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState<string>("");
  const [resolutionOption, setResolutionOption] = useState<string>("1080");
  const [resolution, setResolution] = useState<string | null>(null);

  /* ---------------- telemetry state ---------------- */
  const [cameraFps, setCameraFps] = useState(0);
  const [rollingInferenceFps, setRollingInferenceFps] = useState(0);
  const [averageFps, setAverageFps] = useState(0);
  const [captureTime, setCaptureTime] = useState<number | null>(null);
  const [backendLatency, setBackendLatency] = useState<number | null>(null);
  const [inferenceTime, setInferenceTime] = useState<number | null>(null);
  const [renderTime, setRenderTime] = useState<number | null>(null);
  const [totalLatency, setTotalLatency] = useState<number | null>(null);

  /* ---------------- DOM refs ---------------- */
  const frameRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  /* ---------------- mutable "settings" refs (avoid stale closures) ---------------- */
  const boxesRef = useRef(boxes);
  const labelsRef = useRef(labels);
  const showConfRef = useRef(showConf);
  const detectionPausedRef = useRef(detectionPaused);
  const detectionsRef = useRef<Detection[]>([]);

  /* ---------------- detection-loop refs ---------------- */
  const detectingRef = useRef(false);
  const loopActiveRef = useRef(false);
  const frameTokenRef = useRef(0);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);

  /* ---------------- FPS accounting refs ---------------- */
  const sessionStartRef = useRef(performance.now());
  const completedInferencesRef = useRef(0);
  const inferenceFpsWindowRef = useRef<number[]>([]);
  const lastInferenceCompletionRef = useRef<number | null>(null);

  /* ---------------- recording refs ---------------- */
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunks = useRef<Blob[]>([]);
  const recordingRafRef = useRef<number | null>(null);

  const streaming = cameraStatus === "streaming";

  /* keep refs in sync with reactive state so imperative code never sees stale values */
  useEffect(() => {
    boxesRef.current = boxes;
    requestRedraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boxes]);
  useEffect(() => {
    labelsRef.current = labels;
    requestRedraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labels]);
  useEffect(() => {
    showConfRef.current = showConf;
    requestRedraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showConf]);
  useEffect(() => {
    detectionPausedRef.current = detectionPaused;
  }, [detectionPaused]);
  useEffect(() => {
    detectionsRef.current = detections;
    requestRedraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detections]);

  /* --------------------------------------------------------------------- */
  /*  Device enumeration                                                    */
  /* --------------------------------------------------------------------- */

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      setDevices(all.filter((d) => d.kind === "videoinput"));
    } catch (err) {
      console.error("Failed to enumerate devices:", err);
    }
  }, []);

  useEffect(() => {
    refreshDevices();
    navigator.mediaDevices?.addEventListener?.("devicechange", refreshDevices);
    return () => {
      navigator.mediaDevices?.removeEventListener?.("devicechange", refreshDevices);
    };
  }, [refreshDevices]);

  /* --------------------------------------------------------------------- */
  /*  Overlay drawing (object-fit: contain aware, DPR aware)                */
  /* --------------------------------------------------------------------- */

  const drawOverlay = useCallback(() => {
    const overlay = overlayRef.current;
    const video = videoRef.current;
    const container = frameRef.current;
    if (!overlay || !video || !container) return;

    const containerRect = container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const cssWidth = containerRect.width;
    const cssHeight = containerRect.height;
    if (cssWidth === 0 || cssHeight === 0) return;

    const targetW = Math.round(cssWidth * dpr);
    const targetH = Math.round(cssHeight * dpr);
    if (overlay.width !== targetW || overlay.height !== targetH) {
      overlay.width = targetW;
      overlay.height = targetH;
    }

    const ctx = overlay.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    const videoW = video.videoWidth;
    const videoH = video.videoHeight;
    if (!videoW || !videoH) return;

    const { scale, offsetX, offsetY } = computeContainRect(cssWidth, cssHeight, videoW, videoH);

    const showBoxes = boxesRef.current;
    const showLabels = labelsRef.current;
    const showConfidence = showConfRef.current;

    for (const det of detectionsRef.current) {
      const [bx1, by1, bx2, by2] = det.bbox;
      const x1 = offsetX + bx1 * scale;
      const y1 = offsetY + by1 * scale;
      const x2 = offsetX + bx2 * scale;
      const y2 = offsetY + by2 * scale;
      const color = det.color;

      if (showBoxes) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
      }

      if (showLabels) {
        const label = showConfidence
          ? `${det.className} ${(det.confidence * 100).toFixed(0)}%`
          : det.className;
        ctx.font = "600 13px Inter, system-ui, sans-serif";
        const textWidth = ctx.measureText(label).width;
        const paddingX = 8;
        const labelHeight = 22;
        const labelWidth = textWidth + paddingX * 2;
        const labelY = Math.max(0, y1 - labelHeight);

        ctx.fillStyle = color;
        roundRect(ctx, x1, labelY, labelWidth, labelHeight, 6);
        ctx.fill();

        ctx.fillStyle = getContrastTextColor(color);
        ctx.textBaseline = "middle";
        ctx.fillText(label, x1 + paddingX, labelY + labelHeight / 2 + 1);
      }
    }
  }, []);

  const requestRedraw = useCallback(() => {
    if (rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      drawOverlay();
    });
  }, [drawOverlay]);

  /* Keep overlay synced across resize, fullscreen, zoom, and intrinsic
     video-resolution changes (camera switch / device change). */
  useEffect(() => {
    const container = frameRef.current;
    if (!container) return;

    const ro = new ResizeObserver(() => requestRedraw());
    ro.observe(container);

    const onFullscreenChange = () => requestRedraw();
    const onWindowResize = () => requestRedraw();
    document.addEventListener("fullscreenchange", onFullscreenChange);
    window.addEventListener("resize", onWindowResize);
    window.addEventListener("orientationchange", onWindowResize);

    return () => {
      ro.disconnect();
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      window.removeEventListener("resize", onWindowResize);
      window.removeEventListener("orientationchange", onWindowResize);
    };
  }, [requestRedraw]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onLoadedMeta = () => requestRedraw();
    const onVideoResize = () => requestRedraw();
    video.addEventListener("loadedmetadata", onLoadedMeta);
    video.addEventListener("resize", onVideoResize);
    return () => {
      video.removeEventListener("loadedmetadata", onLoadedMeta);
      video.removeEventListener("resize", onVideoResize);
    };
  }, [requestRedraw]);

  useEffect(() => {
    if (streaming) requestRedraw();
  }, [streaming, requestRedraw]);

  /* --------------------------------------------------------------------- */
  /*  Real camera FPS measurement (measured, not assumed)                   */
  /* --------------------------------------------------------------------- */

  useEffect(() => {
    if (!streaming) {
      setCameraFps(0);
      return;
    }
    const video = videoRef.current;
    if (!video) return;

    let frameCount = 0;
    let windowStart = performance.now();
    let cancelled = false;
    let rvfcHandle: number | null = null;
    let rafHandle: number | null = null;

    const supportsRVFC = typeof (video as any).requestVideoFrameCallback === "function";

    const onVideoFrame = () => {
      if (cancelled) return;
      frameCount += 1;
      rvfcHandle = (video as any).requestVideoFrameCallback(onVideoFrame);
    };
    const onAnimationFrame = () => {
      if (cancelled) return;
      frameCount += 1;
      rafHandle = requestAnimationFrame(onAnimationFrame);
    };

    if (supportsRVFC) {
      rvfcHandle = (video as any).requestVideoFrameCallback(onVideoFrame);
    } else {
      rafHandle = requestAnimationFrame(onAnimationFrame);
    }

    const interval = window.setInterval(() => {
      const now = performance.now();
      const elapsedSec = (now - windowStart) / 1000;
      if (elapsedSec > 0) setCameraFps(frameCount / elapsedSec);
      frameCount = 0;
      windowStart = now;
    }, CAMERA_FPS_SAMPLE_MS);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      if (supportsRVFC && rvfcHandle != null) {
        (video as any).cancelVideoFrameCallback?.(rvfcHandle);
      }
      if (rafHandle != null) cancelAnimationFrame(rafHandle);
    };
  }, [streaming]);

  /* --------------------------------------------------------------------- */
  /*  Inference (single-flight, skip-if-busy, real inference FPS)          */
  /* --------------------------------------------------------------------- */

  const detectFrame = useCallback(async () => {
    if (detectingRef.current) return; // never allow concurrent inference
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth) return;

    detectingRef.current = true;
    const frameToken = ++frameTokenRef.current;
    const captureStart = performance.now();

    try {
      const canvas = captureCanvasRef.current ?? document.createElement("canvas");
      captureCanvasRef.current = canvas;
      if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
      if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.85),
      );
      if (!blob) return;
      const captureEnd = performance.now();

      const file = new File([blob], "frame.jpg", { type: "image/jpeg" });

      const backendStart = performance.now();
      const response = (await detectImage(file)) as unknown as DetectApiResponse;
      const backendEnd = performance.now();

      // Discard results that arrive after the loop was stopped/restarted.
      if (!loopActiveRef.current || frameToken !== frameTokenRef.current) return;

      const rawDetections = response?.data?.detections ?? [];
      const serverInferenceMs = response?.data?.inference_time_ms ?? response?.data?.inference_time;

      const completedAt = performance.now();
      const nowLabel = new Date().toLocaleTimeString();

      const mapped: Detection[] = rawDetections.map((item, index) => ({
        id: `${completedAt.toFixed(0)}-${index}`,
        className: item.class,
        confidence: item.confidence,
        bbox: item.bbox,
        color: getClassColor(item.class),
        time: nowLabel,
      }));

      setDetections(mapped);

      /* ---- timings ---- */
      const captureMs = captureEnd - captureStart;
      const backendMs = backendEnd - backendStart;
      const renderMs = performance.now() - completedAt; // negligible, canvas draw is sync
      const totalMs = captureMs + backendMs + renderMs;

      setCaptureTime(captureMs);
      setBackendLatency(backendMs);
      setInferenceTime(serverInferenceMs ?? backendMs);
      setRenderTime(renderMs);
      setTotalLatency(totalMs);

      /* ---- inference FPS = 1 / time between completed inference results ---- */
      const last = lastInferenceCompletionRef.current;
      lastInferenceCompletionRef.current = completedAt;
      if (last != null) {
        const delta = completedAt - last;
        const instantFps = delta > 0 ? 1000 / delta : 0;

        const win = inferenceFpsWindowRef.current;
        win.push(instantFps);
        if (win.length > FPS_ROLLING_WINDOW) win.shift();
        const avgWindowFps = win.reduce((a, b) => a + b, 0) / win.length;
        setRollingInferenceFps(avgWindowFps);
      }

      completedInferencesRef.current += 1;
      const elapsedSinceStart = (completedAt - sessionStartRef.current) / 1000;
      setAverageFps(
        elapsedSinceStart > 0 ? completedInferencesRef.current / elapsedSinceStart : 0,
      );
    } catch (err) {
      console.error("Detection frame failed:", err);
    } finally {
      detectingRef.current = false;
    }
  }, [setDetections]);

  const runDetectionLoop = useCallback(() => {
    if (loopActiveRef.current) return;
    loopActiveRef.current = true;

    const step = async () => {
      if (!loopActiveRef.current) return;
      if (!detectionPausedRef.current) {
        await detectFrame();
      }
      if (loopActiveRef.current) {
        window.setTimeout(step, DETECTION_LOOP_DELAY_MS);
      }
    };
    step();
  }, [detectFrame]);

  const stopDetectionLoop = useCallback(() => {
    loopActiveRef.current = false;
  }, []);

  /* --------------------------------------------------------------------- */
  /*  Camera lifecycle                                                      */
  /* --------------------------------------------------------------------- */

  const stopCameraRef = useRef<() => void>(() => {});

  const handleTrackEnded = useCallback(() => {
    toast.error("Camera device disconnected");
    stopCameraRef.current();
  }, []);

  const stopCamera = useCallback(() => {
    stopDetectionLoop();
    detectingRef.current = false;
    frameTokenRef.current += 1; // invalidate any in-flight response

    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((t) => {
        t.removeEventListener("ended", handleTrackEnded);
        t.stop();
      });
    }
    streamRef.current = null;

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
      recorderRef.current = null;
      setRecording(false);
    }

    const overlay = overlayRef.current;
    if (overlay) {
      const ctx = overlay.getContext("2d");
      ctx?.clearRect(0, 0, overlay.width, overlay.height);
    }

    setDetections([]);
    setCameraFps(0);
    setRollingInferenceFps(0);
    setAverageFps(0);
    setCaptureTime(null);
    setBackendLatency(null);
    setInferenceTime(null);
    setRenderTime(null);
    setTotalLatency(null);

    setCameraActive(false);
    setCameraStatus("idle");
  }, [handleTrackEnded, setCameraActive, setCameraStatus, setDetections, stopDetectionLoop]);

  useEffect(() => {
    stopCameraRef.current = stopCamera;
  }, [stopCamera]);

  const startCamera = useCallback(
    async (overrideDeviceId?: string) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraStatus(
          "error",
          "Camera API unavailable in this browser or context (HTTPS required).",
        );
        toast.error("Camera API unavailable in this browser");
        return;
      }

      const targetDeviceId = overrideDeviceId ?? deviceId;
      const preset = RESOLUTION_PRESETS[resolutionOption];

      setStarting(true);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            deviceId: targetDeviceId ? { exact: targetDeviceId } : undefined,
            width: preset ? { ideal: preset.width } : undefined,
            height: preset ? { ideal: preset.height } : undefined,
          },
          audio: false,
        });

        // Fully release the previous stream before swapping in the new one.
        streamRef.current?.getTracks().forEach((t) => {
          t.removeEventListener("ended", handleTrackEnded);
          t.stop();
        });
        streamRef.current = stream;

        const track = stream.getVideoTracks()[0];
        track.addEventListener("ended", handleTrackEnded);

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }

        await new Promise<void>((resolve) => {
          const video = videoRef.current;
          if (!video || video.readyState >= 1) return resolve();
          video.onloadedmetadata = () => resolve();
        });

        const video = videoRef.current;
        const settings = track.getSettings();
        const width = video?.videoWidth || settings.width;
        const height = video?.videoHeight || settings.height;
        if (width && height) setResolution(`${width}×${height}`);
        if (!targetDeviceId && settings.deviceId) setDeviceId(settings.deviceId);

        sessionStartRef.current = performance.now();
        completedInferencesRef.current = 0;
        inferenceFpsWindowRef.current = [];
        lastInferenceCompletionRef.current = null;

        setCameraActive(true);
        setCameraStatus("streaming");
        await refreshDevices();
        toast.success("Camera stream started");
        requestRedraw();
        runDetectionLoop();
      } catch (err) {
        const e = err as DOMException;
        const message =
          e?.name === "NotAllowedError" || e?.name === "SecurityError"
            ? "Camera permission denied. Allow camera access in your browser settings and try again."
            : e?.name === "NotFoundError" || e?.name === "OverconstrainedError"
              ? "No camera found on this device."
              : e?.name === "NotReadableError"
                ? "Camera is already in use by another application."
                : (e?.message ?? "Unable to start the camera.");
        setCameraActive(false);
        setCameraStatus("error", message);
        toast.error(message);
      } finally {
        setStarting(false);
      }
    },
    [
      deviceId,
      resolutionOption,
      handleTrackEnded,
      setCameraActive,
      setCameraStatus,
      refreshDevices,
      requestRedraw,
      runDetectionLoop,
    ],
  );

  useEffect(() => {
    return () => {
      stopCameraRef.current();
    };
  }, []);

  const handleDeviceChange = (value: string) => {
    setDeviceId(value);
    if (streaming) {
      toast("Switching camera…");
      startCamera(value);
    }
  };

  const handleResolutionChange = (value: string) => {
    setResolutionOption(value);
    if (streaming) {
      toast("Applying new resolution…");
      startCamera(deviceId);
    }
  };

  /* --------------------------------------------------------------------- */
  /*  Capture / screenshot / recording                                      */
  /* --------------------------------------------------------------------- */

  const captureFrame = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);

    const link = document.createElement("a");
    link.download = `capture-${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    toast.success("Frame saved");
  }, []);

  const takeScreenshot = useCallback(() => {
    const video = videoRef.current;
    const overlay = overlayRef.current;
    const container = frameRef.current;
    if (!video || !overlay || !container || !video.videoWidth) return;

    const videoW = video.videoWidth;
    const videoH = video.videoHeight;

    const canvas = document.createElement("canvas");
    canvas.width = videoW;
    canvas.height = videoH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // 1) raw camera frame at native resolution
    ctx.drawImage(video, 0, 0, videoW, videoH);

    // 2) locate the video-content region inside the overlay canvas (which
    //    covers the whole container, including any letterbox bars), then
    //    composite only that region so boxes/labels align pixel-for-pixel.
    const dpr = window.devicePixelRatio || 1;
    const rect = container.getBoundingClientRect();
    const { offsetX, offsetY, width, height } = computeContainRect(
      rect.width,
      rect.height,
      videoW,
      videoH,
    );

    ctx.drawImage(
      overlay,
      offsetX * dpr,
      offsetY * dpr,
      width * dpr,
      height * dpr,
      0,
      0,
      videoW,
      videoH,
    );

    const link = document.createElement("a");
    link.download = `screenshot-${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    toast.success("Screenshot saved");
  }, []);

  const startRecording = useCallback(() => {
    const video = videoRef.current;
    const overlay = overlayRef.current;
    const container = frameRef.current;
    if (!video || !overlay || !container || !video.videoWidth) {
      toast.error("Start the camera before recording");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const drawFrame = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.drawImage(video, 0, 0, w, h);

      const dpr = window.devicePixelRatio || 1;
      const rect = container.getBoundingClientRect();
      const { offsetX, offsetY, width, height } = computeContainRect(rect.width, rect.height, w, h);

      ctx.drawImage(overlay, offsetX * dpr, offsetY * dpr, width * dpr, height * dpr, 0, 0, w, h);
      recordingRafRef.current = requestAnimationFrame(drawFrame);
    };
    drawFrame();

    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, {
      mimeType: MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : "video/webm",
    });

    recordedChunks.current = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) recordedChunks.current.push(event.data);
    };
    recorder.onstop = () => {
      if (recordingRafRef.current != null) {
        cancelAnimationFrame(recordingRafRef.current);
        recordingRafRef.current = null;
      }
      const blob = new Blob(recordedChunks.current, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `recording-${Date.now()}.webm`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Recording saved");
    };

    recorder.start();
    recorderRef.current = recorder;
    setRecording(true);
    toast.success("Recording started");
  }, []);

  const stopRecording = useCallback(() => {
    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecording(false);
  }, []);

  /* --------------------------------------------------------------------- */
  /*  Derived data                                                          */
  /* --------------------------------------------------------------------- */

  const objectCounts = useMemo(() => {
    const counts = new Map<string, { count: number; color: string }>();
    for (const det of detections) {
      const existing = counts.get(det.className);
      if (existing) existing.count += 1;
      else counts.set(det.className, { count: 1, color: det.color });
    }
    return Array.from(counts.entries())
      .map(([className, v]) => ({ className, count: v.count, color: v.color }))
      .sort((a, b) => b.count - a.count);
  }, [detections]);

  const totalDetections = detections.length;

  /* --------------------------------------------------------------------- */
  /*  Render                                                                */
  /* --------------------------------------------------------------------- */

  return (
    <div className="space-y-4">
      <PageHeader
        title="Live Webcam Detection"
        description="Streaming inference from the local capture device through the YOLO11 pipeline."
        actions={
          <>
            <StatusBadge
              tone={streaming ? "online" : cameraStatus === "error" ? "critical" : "idle"}
              label={
                streaming ? "Streaming" : cameraStatus === "error" ? "Camera error" : "Standby"
              }
              pulse={streaming}
            />
            <StatusBadge
              tone={streaming ? "info" : "idle"}
              label="Latency"
              value={streaming ? fmtMs(totalLatency) : DASH}
            />
          </>
        }
      />

      {cameraError ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <span>{cameraError}</span>
          <Button
            size="sm"
            variant="outline"
            className="rounded-xl border-destructive/40 text-destructive hover:text-destructive"
            onClick={() => startCamera()}
            disabled={starting}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </Button>
        </div>
      ) : null}

      <div className="grid gap-3 xl:grid-cols-[2fr_1fr]">
        <Panel
          title="Camera feed"
          subtitle={
            streaming ? `Local device · ${resolution ?? "resolution --"}` : "No camera stream"
          }
          bodyClassName="p-3 sm:p-5"
          actions={
            <StatusBadge
              tone={recording ? "critical" : "idle"}
              label={recording ? "REC" : "Idle"}
              pulse={recording}
            />
          }
        >
          <div
            ref={frameRef}
            className={`relative overflow-hidden rounded-2xl border border-border/70 flex items-center justify-center ${
              nightMode ? "bg-success/5" : "bg-background/60"
            }`}
            style={{
              width: "100%",
              maxWidth: "900px",
              aspectRatio: "16 / 9",
              margin: "0 auto",
            }}
          >
            <div className="grid-backdrop absolute inset-0" />
            <video
              ref={videoRef}
              playsInline
              muted
              className={streaming ? "" : "hidden"}
              style={{ width: "100%", height: "100%", objectFit: "contain" }}
            />
            <canvas ref={overlayRef} className="absolute inset-0 pointer-events-none" />
            <div
              className="absolute inset-0 opacity-25"
              style={{
                backgroundImage:
                  "linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)",
                backgroundSize: "48px 48px",
              }}
            />
            {streaming ? (
              <div className="scanline absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-accent/25 to-transparent" />
            ) : (
              <div className="absolute inset-0 grid place-items-center text-center">
                <div>
                  {starting ? (
                    <Loader2 className="mx-auto h-10 w-10 animate-spin text-muted-foreground" />
                  ) : (
                    <CameraOff className="mx-auto h-10 w-10 text-muted-foreground" />
                  )}
                  <p className="mt-3 text-sm text-muted-foreground">
                    {starting
                      ? "Connecting to camera…"
                      : "Camera offline — press Start Camera to begin inference"}
                  </p>
                </div>
              </div>
            )}

            <div className="absolute top-3 left-3 flex flex-wrap gap-2">
              <StatusBadge
                tone={streaming ? "online" : "idle"}
                label="FPS"
                value={streaming ? fmtFps(rollingInferenceFps) : DASH}
              />
              <StatusBadge
                tone={streaming ? "info" : "idle"}
                label="Inference"
                value={streaming ? fmtMs(inferenceTime) : DASH}
              />
              <StatusBadge tone="idle" label={streaming ? (resolution ?? DASH) : DASH} />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Button className="rounded-xl" onClick={() => startCamera()} disabled={streaming || starting}>
              {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
              Start Camera
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => {
                stopCamera();
                toast("Camera stream stopped");
              }}
              disabled={!streaming}
            >
              <CameraOff className="h-4 w-4" /> Stop Camera
            </Button>
            <Button variant="outline" className="rounded-xl" onClick={captureFrame} disabled={!streaming}>
              <ImageDown className="h-4 w-4" /> Capture Frame
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => (recording ? stopRecording() : startRecording())}
              disabled={!streaming}
            >
              <Circle className="h-4 w-4" /> {recording ? "Stop Record" : "Record Video"}
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => frameRef.current?.requestFullscreen?.()}
            >
              <Expand className="h-4 w-4" /> Fullscreen
            </Button>
            <Button variant="outline" className="rounded-xl" onClick={takeScreenshot} disabled={!streaming}>
              <Download className="h-4 w-4" /> Screenshot
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => setDetectionPaused(!detectionPaused)}
              disabled={!streaming}
            >
              {detectionPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              {detectionPaused ? "Resume Detection" : "Pause Detection"}
            </Button>
          </div>

          {/* Live per-class object count — also fills the space below the feed */}
          <div className="mt-4 rounded-2xl border border-border/60 bg-background/30 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                Live object count
              </span>
              <span className="font-mono text-xs text-muted-foreground">
                {totalDetections} total
              </span>
            </div>
            {objectCounts.length ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {objectCounts.map((o) => (
                  <div
                    key={o.className}
                    className="flex items-center gap-2 rounded-xl border border-border/60 bg-background/40 px-3 py-1.5 text-sm"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: o.color }}
                    />
                    <span className="capitalize">{o.className}</span>
                    <span className="font-mono text-muted-foreground">{o.count}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                {streaming ? "No objects detected yet." : "Start the camera to see live counts."}
              </p>
            )}
          </div>
        </Panel>

        <div className="space-y-3">
          <Panel title="Inference controls" delay={0.1}>
            <div className="space-y-5">
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Camera</Label>
                <Select value={deviceId} onValueChange={handleDeviceChange}>
                  <SelectTrigger className="rounded-xl bg-background/40">
                    <SelectValue
                      placeholder={devices.length ? "Select camera" : "No cameras detected"}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {devices.map((d, i) => (
                      <SelectItem key={d.deviceId || i} value={d.deviceId || `device-${i}`}>
                        {d.label || `Camera ${i + 1}`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Resolution</Label>
                <Select value={resolutionOption} onValueChange={handleResolutionChange}>
                  <SelectTrigger className="rounded-xl bg-background/40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="720">1280 × 720</SelectItem>
                    <SelectItem value="1080">1920 × 1080</SelectItem>
                    <SelectItem value="1440">2560 × 1440</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <Label className="text-muted-foreground">Confidence threshold</Label>
                  <span className="font-mono">{(confidence / 100).toFixed(2)}</span>
                </div>
                <Slider value={[confidence]} onValueChange={(v) => setConfidence(v[0])} max={100} />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <Label className="text-muted-foreground">IOU threshold</Label>
                  <span className="font-mono">{(iou / 100).toFixed(2)}</span>
                </div>
                <Slider value={[iou]} onValueChange={(v) => setIou(v[0])} max={100} />
              </div>
              {[
                ["Show bounding boxes", boxes, setBoxes],
                ["Show labels", labels, setLabels],
                ["Show confidence", showConf, setShowConf],
                ["Night mode", nightMode, setNightMode],
              ].map(([label, value, setter]) => (
                <div key={label as string} className="flex items-center justify-between">
                  <Label className="text-sm">{label as string}</Label>
                  <Switch
                    checked={value as boolean}
                    onCheckedChange={setter as (v: boolean) => void}
                  />
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Pipeline telemetry" delay={0.16}>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {[
                ["Inference FPS", fmtFps(streaming ? rollingInferenceFps : null)],
                ["Camera FPS", fmtFps(streaming ? cameraFps : null)],
                ["Average FPS", fmtFps(streaming ? averageFps : null)],
                ["Backend Latency", fmtMs(streaming ? backendLatency : null)],
                ["Inference Time", fmtMs(streaming ? inferenceTime : null)],
                ["Frame Time", fmtMs(streaming ? (captureTime ?? 0) + (renderTime ?? 0) : null)],
                ["Total Latency", fmtMs(streaming ? totalLatency : null)],
                ["Resolution", streaming ? (resolution ?? DASH) : DASH],
                [
                  "Backend",
                  backendStatus === "online"
                    ? "Online"
                    : backendStatus === "connecting"
                      ? "Connecting"
                      : "Offline",
                ],
                ["Model", DASH],
                ["Objects", streaming ? String(totalDetections) : DASH],
                [
                  "Connection",
                  streaming ? "Streaming" : cameraStatus === "error" ? "Error" : "Idle",
                ],
                ["GPU usage", DASH],
                ["CPU usage", DASH],
              ].map(([k, v]) => (
                <div key={k} className="rounded-2xl border border-border/60 bg-background/30 p-3">
                  <dt className="text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                    {k}
                  </dt>
                  <dd className="mt-1 font-mono text-sm">{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        </div>
      </div>

      <Panel
        title="Detected objects"
        subtitle={`${detections.length} detections buffered`}
        delay={0.2}
      >
        <DetectionTable detections={detections} onClear={clearDetections} />
      </Panel>
    </div>
  );
}