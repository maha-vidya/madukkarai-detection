import { createFileRoute } from "@tanstack/react-router";
import { useState, useRef, useEffect } from "react";
import { RotateCcw, Play, Download, Search, X } from "lucide-react";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { UploadZone } from "@/components/ui-kit/UploadZone";
import { DetectionTable } from "@/components/ui-kit/DetectionTable";
import { LoadingSpinner } from "@/components/ui-kit/LoadingSpinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { detectImage } from "@/api/detection";
import { apiError } from "@/api/threat";
import type { Detection } from "@/lib/api";
import { toast } from "sonner";

export const Route = createFileRoute("/image-detection")({
  head: () => ({
    meta: [
      { title: "Image Detection | ASTROX AI" },

      {
        name: "description",
        content: "Upload an image and detect objects using the YOLO11 AI model.",
      },

      {
        property: "og:title",
        content: "Image Detection | ASTROX AI",
      },

      {
        property: "og:description",
        content: "Upload an image and detect objects using the YOLO11 AI model.",
      },
    ],
  }),
  component: ImageDetectionPage,
});

function ImageDetectionPage() {
  const [preview, setPreview] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Detection[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  // Open-vocabulary search: comma-separated object names. Empty = default model.
  const [prompt, setPrompt] = useState("");
  const [lastMode, setLastMode] = useState<"default" | "prompt">("default");
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const handleFile = (file: File) => {
    setSelectedFile(file);
    setResults([]);
    setPreview(URL.createObjectURL(file));
    toast.success(`${file.name} loaded`);
  };

  const run = async () => {
    if (!selectedFile) return;

    try {
      setRunning(true);

      const response = await detectImage(selectedFile, prompt);

      const colors = ["#22c55e", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6"];
      const detections = response.data.detections.map(
        (item: { class: string; confidence: number; bbox: Detection["bbox"] }, index: number) => ({
          id: (index + 1).toString(),
          className: item.class,
          confidence: item.confidence,
          bbox: item.bbox,
          color: colors[index % colors.length],
          time: new Date().toLocaleTimeString(),
        }),
      );

      setResults(detections);
      setLastMode(response.data.mode === "prompt" ? "prompt" : "default");

      toast.success(
        prompt.trim()
          ? `Searched for: ${prompt.trim()} — ${detections.length} found`
          : "Detection completed",
      );
    } catch (error) {
      console.error(error);

      toast.error(apiError(error, "Detection failed"));
    } finally {
      setRunning(false);
    }
  };

  const reset = () => {
    if (preview) {
      URL.revokeObjectURL(preview);
    }

    setPreview(null);
    setResults([]);
    setSelectedFile(null);
  };

  useEffect(() => {
    if (!preview) return;

    const canvas = canvasRef.current;

    if (!canvas) return;

    const ctx = canvas.getContext("2d");

    if (!ctx) return;

    const img = new Image();

    img.src = preview;

    img.onload = () => {
      const containerWidth = canvas.parentElement?.clientWidth || img.width;

      const scale = containerWidth / img.width;

      canvas.width = containerWidth;
      canvas.height = img.height * scale;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      ctx.lineWidth = 3;
      ctx.font = "18px Arial";

      results.forEach((d) => {
        const [x1, y1, x2, y2] = d.bbox;

        const sx1 = x1 * scale;
        const sy1 = y1 * scale;
        const sx2 = x2 * scale;
        const sy2 = y2 * scale;

        ctx.strokeStyle = d.color;

        ctx.strokeRect(sx1, sy1, sx2 - sx1, sy2 - sy1);

        const label = `${d.className} ${(d.confidence * 100).toFixed(1)}%`;

        const textWidth = ctx.measureText(label).width;

        ctx.fillStyle = d.color;
        ctx.fillRect(sx1, Math.max(0, sy1 - 24), textWidth + 12, 24);

        ctx.fillStyle = "white";
        ctx.fillText(label, sx1 + 6, Math.max(18, sy1 - 6));
      });
    };
  }, [preview, results]);
  return (
    <div className="space-y-4">
      <PageHeader
        title="Image Detection"
        description="Upload an image to detect and classify objects"
        actions={
          <>
            <Button className="rounded-xl" onClick={run} disabled={!preview || running}>
              <Play className="h-4 w-4" /> Run Detection
            </Button>
            <Button variant="outline" className="rounded-xl" onClick={reset}>
              <RotateCcw className="h-4 w-4" /> Reset
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              disabled={running || !results.length}
              onClick={() => {
                const canvas = canvasRef.current;

                if (!canvas) return;

                const link = document.createElement("a");

                link.download = `detection-${Date.now()}.png`;
                link.href = canvas.toDataURL("image/png");

                link.click();
              }}
            >
              <Download className="h-4 w-4" /> Download Result
            </Button>
          </>
        }
      />

      <Panel
        title="What should I look for?"
        subtitle="Type any objects, separated by commas, to search with open-vocabulary AI (YOLOE). Leave empty to use the standard drone model."
      >
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (preview && !running) run();
          }}
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. car, person, boat, solar panel"
              maxLength={500}
              className="rounded-xl pl-9 pr-9"
              aria-label="Objects to detect"
            />
            {prompt && (
              <button
                type="button"
                onClick={() => setPrompt("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <Button type="submit" className="rounded-xl" disabled={!preview || running}>
            <Search className="h-4 w-4" /> {prompt.trim() ? "Search" : "Detect all"}
          </Button>
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {[
            "person",
            "car",
            "truck",
            "boat",
            "building",
            "tree",
            "swimming pool",
            "solar panel",
          ].map((word) => (
            <button
              key={word}
              type="button"
              onClick={() =>
                setPrompt((p) => {
                  const items = p
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean);
                  return items.some((i) => i.toLowerCase() === word)
                    ? p
                    : [...items, word].join(", ");
                })
              }
              className="rounded-full border border-border/60 bg-background/30 px-3 py-1 text-xs text-muted-foreground transition hover:border-primary/60 hover:text-foreground"
            >
              + {word}
            </button>
          ))}
        </div>
      </Panel>

      {!preview ? (
        <UploadZone
          accept="image/*"
          hint="JPG, PNG, WEBP or BMP — max 25 MB"
          onFile={handleFile}
          allowPaste
        />
      ) : (
        <div className="grid gap-3 xl:grid-cols-[2fr_1fr]">
          <Panel
            title="Detection Results"
            subtitle="Detected objects with AI-generated bounding boxes and confidence scores."
          >
            <div className="relative rounded-2xl overflow-hidden border border-border/70">
              <canvas ref={canvasRef} className="block w-full h-auto" />
              {running && (
                <div className="absolute inset-0 grid place-items-center bg-background/60">
                  <LoadingSpinner
                    label={
                      prompt.trim()
                        ? `Searching for: ${prompt.trim()}...`
                        : "Running YOLO11 inference..."
                    }
                  />
                </div>
              )}
            </div>
          </Panel>

          <Panel
            title="Detection summary"
            subtitle={
              lastMode === "prompt"
                ? "Mode: custom search (YOLOE)"
                : "Mode: standard model (YOLO11)"
            }
            delay={0.1}
          >
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-2xl border border-border/60 bg-background/30 p-3">
                <dt className="text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                  Objects
                </dt>
                <dd className="mt-1 font-mono text-lg">{results.length}</dd>
              </div>
              <div className="rounded-2xl border border-border/60 bg-background/30 p-3">
                <dt className="text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                  Avg conf
                </dt>
                <dd className="mt-1 font-mono text-lg">
                  {results.length
                    ? `${(
                        (results.reduce((a, b) => a + b.confidence, 0) / results.length) *
                        100
                      ).toFixed(1)}%`
                    : "—"}
                </dd>
              </div>
            </dl>
            <ul className="mt-4 space-y-2">
              {results.map((d) => (
                <li
                  key={d.id}
                  className="flex items-center justify-between rounded-2xl border border-border/60 bg-background/30 px-3 py-2 text-sm"
                >
                  <span className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />
                    {d.className}
                  </span>
                  <span className="font-mono text-xs">{(d.confidence * 100).toFixed(1)}%</span>
                </li>
              ))}
              {!results.length && (
                <li className="text-sm text-muted-foreground">Run detection to see objects.</li>
              )}
            </ul>
          </Panel>
        </div>
      )}

      {results.length > 0 && (
        <Panel title="Detected objects" delay={0.16}>
          <DetectionTable detections={results} onClear={() => setResults([])} />
        </Panel>
      )}
    </div>
  );
}
