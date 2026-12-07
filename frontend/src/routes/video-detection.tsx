import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Download,
  Loader2,
  Maximize,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Wand2,
} from "lucide-react";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { UploadZone } from "@/components/ui-kit/UploadZone";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import { toast } from "sonner";
import { detectVideo } from "@/api/video";

export const Route = createFileRoute("/video-detection")({
  head: () => ({
    meta: [
      { title: "Video Detection | ASTROX AI" },
      {
        name: "description",
        content:
          "Upload MP4, AVI, MOV or MKV footage and run frame-by-frame YOLO11 drone detection with progress tracking.",
      },
      { property: "og:title", content: "Video Detection | ASTROX AI" },
      {
        property: "og:description",
        content: "Frame-by-frame YOLO11 detection on uploaded aerial footage.",
      },
    ],
  }),
  component: VideoDetectionPage,
});

const BACKEND_URL = "http://localhost:8000";

const ACCEPTED_MIME_TYPES = new Set([
  "video/mp4",
  "video/avi",
  "video/x-msvideo",
  "video/quicktime",
  "video/x-matroska",
]);

const ACCEPTED_EXTENSIONS = [".mp4", ".avi", ".mov", ".mkv"];

const PLAYBACK_RATES = [0.5, 1, 1.25, 1.5, 2] as const;

type ProcessingPhase = "idle" | "uploading" | "processing" | "completed" | "error";

interface VideoStats {
  resolution: string;
  video_fps: number;
  processing_fps: number;
  processing_time: number;
  total_frames: number;
  processed_frames: number;
  objects_detected: number;
}

interface DetectVideoResponse {
  success: boolean;
  video: string;
  stats: VideoStats;
}

function isSupportedVideoFile(file: File): boolean {
  if (ACCEPTED_MIME_TYPES.has(file.type)) return true;
  const lower = file.name.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

function extractFilename(path: string): string {
  const parts = path.split("/");
  return parts[parts.length - 1] || "processed-video.mp4";
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function VideoDetectionPage() {
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [processedSrc, setProcessedSrc] = useState<string | null>(null);
  const [processedFilename, setProcessedFilename] = useState<string | null>(null);
  const [stats, setStats] = useState<VideoStats | null>(null);
  const [phase, setPhase] = useState<ProcessingPhase>("idle");

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [ended, setEnded] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const isProcessing = phase === "uploading" || phase === "processing";
  const displaySrc = processedSrc ?? previewSrc;

  // Revoke the object URL for the local preview whenever it's replaced/unmounted.
  useEffect(() => {
    return () => {
      if (previewSrc) URL.revokeObjectURL(previewSrc);
    };
  }, [previewSrc]);

  const resetPlayerState = useCallback(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setEnded(false);
  }, []);

  const handleFile = useCallback(
    (file: File) => {
      if (!isSupportedVideoFile(file)) {
        toast.error("Unsupported format. Please upload MP4, AVI, MOV or MKV.");
        return;
      }

      if (previewSrc) URL.revokeObjectURL(previewSrc);

      setVideoFile(file);
      setPreviewSrc(URL.createObjectURL(file));
      setProcessedSrc(null);
      setProcessedFilename(null);
      setStats(null);
      setPhase("idle");
      resetPlayerState();
      toast.success(`${file.name} ready`);
    },
    [previewSrc, resetPlayerState],
  );

  const handleReplaceFile = useCallback(() => {
    if (previewSrc) URL.revokeObjectURL(previewSrc);
    setVideoFile(null);
    setPreviewSrc(null);
    setProcessedSrc(null);
    setProcessedFilename(null);
    setStats(null);
    setPhase("idle");
    resetPlayerState();
  }, [previewSrc, resetPlayerState]);

  const runDetection = useCallback(async () => {
    if (!videoFile) return;

    setPhase("uploading");
    setStats(null);

    try {
      const resultPromise = detectVideo(videoFile) as Promise<DetectVideoResponse>;
      // The request body (upload) is in flight; once it's queued, the backend
      // work is the frame-by-frame inference pass.
      setPhase("processing");

      const result = await resultPromise;

      if (!result?.success || !result.video || !result.stats) {
        throw new Error("Invalid response from detection service");
      }

      setProcessedSrc(`${BACKEND_URL}${result.video}`);
      setProcessedFilename(extractFilename(result.video));
      setStats(result.stats);
      setPhase("completed");
      resetPlayerState();
      toast.success("Video processed");
    } catch (err) {
      setPhase("error");
      console.error(err);

      if (err instanceof TypeError) {
        toast.error("Backend unavailable. Make sure the server is running.");
      } else if (err instanceof Error) {
        toast.error(err.message || "Processing failed");
      } else {
        toast.error("Processing failed");
      }
    }
  }, [videoFile, resetPlayerState]);

  const handleDownload = useCallback(async () => {
    if (!processedSrc || !processedFilename) return;

    setIsDownloading(true);
    try {
      const response = await fetch(processedSrc);
      if (!response.ok) {
        throw new Error(`Download failed (${response.status})`);
      }
      const blob = await response.blob();
      triggerBlobDownload(blob, processedFilename);
      toast.success("Processed video downloaded");
    } catch (err) {
      console.error(err);
      if (err instanceof TypeError) {
        toast.error("Backend unavailable. Make sure the server is running.");
      } else {
        toast.error("Could not download the processed video");
      }
    } finally {
      setIsDownloading(false);
    }
  }, [processedSrc, processedFilename]);

  const captureFrame = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      toast.error("No frame available to capture yet");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      toast.error("Could not capture frame");
      return;
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) {
        toast.error("Could not capture frame");
        return;
      }
      const stamp = formatTime(video.currentTime).replace(":", "-");
      triggerBlobDownload(blob, `frame-${stamp}.png`);
      toast.success("Frame saved");
    }, "image/png");
  }, []);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.ended) {
      video.currentTime = 0;
      setEnded(false);
    }
    if (video.paused) {
      void video.play();
    } else {
      video.pause();
    }
  }, []);

  const replay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = 0;
    void video.play();
    setEnded(false);
  }, []);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
  }, []);

  const handleVolumeChange = useCallback((val: number[]) => {
    const video = videoRef.current;
    if (!video) return;
    const next = val[0] / 100;
    video.volume = next;
    video.muted = next === 0;
    setVolume(next);
    setMuted(next === 0);
  }, []);

  const handleSeek = useCallback((val: number[]) => {
    const video = videoRef.current;
    if (!video || !video.duration) return;
    video.currentTime = (val[0] / 100) * video.duration;
    setCurrentTime(video.currentTime);
  }, []);

  const cyclePlaybackRate = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const currentIndex = PLAYBACK_RATES.indexOf(playbackRate as (typeof PLAYBACK_RATES)[number]);
    const next = PLAYBACK_RATES[(currentIndex + 1) % PLAYBACK_RATES.length];
    video.playbackRate = next;
    setPlaybackRate(next);
  }, [playbackRate]);

  const toggleFullscreen = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void container.requestFullscreen();
    }
  }, []);

  const seekProgress = duration > 0 ? (currentTime / duration) * 100 : 0;

  const statusLabel: Record<ProcessingPhase, string> = {
    idle: "Idle",
    uploading: "Uploading…",
    processing: "Processing…",
    completed: "Completed",
    error: "Failed",
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Video Detection"
        description="Batch inference over uploaded footage — MP4, AVI, MOV and MKV supported."
      />

      {!videoFile ? (
        <UploadZone
          accept="video/mp4,video/avi,video/quicktime,video/x-matroska,.mkv,.avi,.mov,.mp4"
          hint="MP4 · AVI · MOV · MKV — max 500 MB"
          onFile={handleFile}
        />
      ) : (
        <div className="grid gap-3 xl:grid-cols-[2fr_1fr]">
          <Panel title="Video preview">
            <div ref={containerRef} className="relative">
              <video
                ref={videoRef}
                src={displaySrc ?? undefined}
                className="aspect-video w-full rounded-2xl border border-border/70 bg-black/40"
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => {
                  setPlaying(false);
                  setEnded(true);
                }}
                onVolumeChange={(e) => {
                  setVolume(e.currentTarget.volume);
                  setMuted(e.currentTarget.muted);
                }}
              />
              {isProcessing && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-2xl bg-black/60 backdrop-blur-sm">
                  <Loader2 className="h-6 w-6 animate-spin text-white" />
                  <span className="text-xs tracking-[0.14em] text-white uppercase">
                    {statusLabel[phase]}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-4 space-y-3">
              <div className="space-y-1">
                <Slider
                  value={[seekProgress]}
                  max={100}
                  onValueChange={handleSeek}
                  disabled={!displaySrc || isProcessing}
                />
                <div className="flex justify-between font-mono text-[10px] text-muted-foreground">
                  <span>{formatTime(currentTime)}</span>
                  <span>{formatTime(duration)}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  className="rounded-xl"
                  onClick={togglePlay}
                  disabled={!displaySrc || isProcessing}
                >
                  {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {playing ? "Pause" : "Play"}
                </Button>
                <Button
                  variant="outline"
                  className="rounded-xl"
                  onClick={replay}
                  disabled={!displaySrc || isProcessing || (!ended && currentTime === 0)}
                >
                  <RotateCcw className="h-4 w-4" /> Replay
                </Button>
                <Button
                  variant="outline"
                  className="rounded-xl"
                  onClick={toggleMute}
                  disabled={!displaySrc || isProcessing}
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="h-4 w-4" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </Button>
                <div className="w-24">
                  <Slider
                    value={[muted ? 0 : volume * 100]}
                    max={100}
                    onValueChange={handleVolumeChange}
                    disabled={!displaySrc || isProcessing}
                  />
                </div>
                <Button
                  variant="outline"
                  className="rounded-xl font-mono"
                  onClick={cyclePlaybackRate}
                  disabled={!displaySrc || isProcessing}
                >
                  {playbackRate}x
                </Button>
                <Button
                  variant="outline"
                  className="rounded-xl"
                  onClick={toggleFullscreen}
                  disabled={!displaySrc}
                >
                  <Maximize className="h-4 w-4" />
                </Button>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  className="rounded-xl"
                  onClick={runDetection}
                  disabled={isProcessing}
                >
                  {isProcessing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Wand2 className="h-4 w-4" />
                  )}
                  Run Detection
                </Button>
                <Button
                  variant="outline"
                  className="rounded-xl"
                  onClick={captureFrame}
                  disabled={!displaySrc || isProcessing}
                >
                  <Camera className="h-4 w-4" /> Capture Frame
                </Button>
                <Button
                  variant="outline"
                  className="rounded-xl"
                  disabled={phase !== "completed" || !processedSrc || isDownloading}
                  onClick={handleDownload}
                >
                  {isDownloading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  Download Processed Video
                </Button>
                <Button
                  variant="outline"
                  className="rounded-xl"
                  onClick={handleReplaceFile}
                  disabled={isProcessing}
                >
                  Replace file
                </Button>
              </div>
            </div>
          </Panel>

          <Panel title="Processing status" delay={0.1}>
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Status</span>
                  <span className="font-mono">{statusLabel[phase]}</span>
                </div>
                <Progress
                  value={phase === "completed" ? 100 : undefined}
                  className={`mt-2 ${isProcessing ? "animate-pulse" : ""}`}
                />
              </div>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                {(
                  [
                    ["Resolution", stats?.resolution ?? "—"],
                    ["Video FPS", stats ? stats.video_fps.toString() : "—"],
                    ["Processing FPS", stats ? stats.processing_fps.toFixed(1) : "—"],
                    ["Processing time", stats ? `${stats.processing_time.toFixed(1)}s` : "—"],
                    ["Total frames", stats ? stats.total_frames.toString() : "—"],
                    ["Processed frames", stats ? stats.processed_frames.toString() : "—"],
                    ["Objects detected", stats ? stats.objects_detected.toString() : "—"],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className="rounded-2xl border border-border/60 bg-background/30 p-3">
                    <dt className="text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                      {k}
                    </dt>
                    <dd className="mt-1 font-mono">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}