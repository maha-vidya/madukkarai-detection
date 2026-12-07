import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Download, FileText, Play, RotateCcw, ShieldCheck, Siren } from "lucide-react";
import { toast } from "sonner";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { UploadZone } from "@/components/ui-kit/UploadZone";
import { LoadingSpinner } from "@/components/ui-kit/LoadingSpinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  apiError,
  cameraApi,
  notifyMissionsChanged,
  threatApi,
  type Camera,
  type ThreatConfig,
  type ThreatDetectResponse,
} from "@/api/threat";
import { DetectionImage } from "@/components/threat/DetectionImage";
import { LevelBadge } from "@/components/threat/LevelBadge";
import { notifyAlertsChanged } from "@/components/threat/AlertWatcher";
import { LEVEL_COLOR, countsText } from "@/lib/threat-ui";

export const Route = createFileRoute("/image-detection")({
  head: () => ({
    meta: [
      { title: "Image Detection | Madukkarai Animal Threat Watch" },
      {
        name: "description",
        content:
          "Upload a camera or drone image and type the animals or objects YOLOE should look for.",
      },
    ],
  }),
  component: ImageDetectionPage,
});

const NO_CAMERA = "";

function ImageDetectionPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<ThreatDetectResponse | null>(null);
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [cameraId, setCameraId] = useState(NO_CAMERA);
  const [classes, setClasses] = useState("");
  const [showNeutral, setShowNeutral] = useState(true);
  const [config, setConfig] = useState<ThreatConfig | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    cameraApi
      .list()
      .then(({ data }) => setCameras(data.cameras.filter((c) => c.active)))
      .catch(() => {});
    threatApi
      .getConfig()
      .then(({ data }) => {
        setConfig(data.config);
        setClasses((c) => c || data.defaultSearch);
      })
      .catch(() => {});
  }, []);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const handleFile = (f: File) => {
    setFile(f);
    setResult(null);
    setPreview(URL.createObjectURL(f));
  };

  const run = async () => {
    if (!file) return;
    setRunning(true);
    try {
      const { data } = await threatApi.detect(file, { cameraId: cameraId || undefined, classes });
      setResult(data);
      notifyMissionsChanged();
      if (data.threat) {
        toast.error(`${data.threat.level.toUpperCase()}: ${countsText(data.threat.counts)}`, {
          description: "Alert logged and notifications sent (if configured).",
        });
        notifyAlertsChanged();
      } else {
        toast.success(
          data.detections.length ? "Found — no threat animals" : "Nothing found for those classes",
        );
      }
    } catch (e) {
      toast.error(apiError(e, "Detection failed"));
    } finally {
      setRunning(false);
    }
  };

  const reportLink = result?.missionId && (
    <Button asChild variant="outline" className="w-full rounded-xl">
      <Link to="/history/$missionId" params={{ missionId: result.missionId }}>
        <FileText className="h-4 w-4" />
        {result.alertId ? "Alert logged — open mission report" : "Saved — open mission report"}
      </Link>
    </Button>
  );

  const reset = () => {
    setFile(null);
    setPreview(null);
    setResult(null);
  };

  const threats = result?.detections.filter((d) => d.isThreat) ?? [];
  const others = result?.detections.filter((d) => !d.isThreat) ?? [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Image Detection"
        description="Still-image check: type what to look for. YOLOE searches only those classes; an alarm sounds only for threat animals. Each check is saved in the Mission Report."
        actions={
          <>
            <Button className="rounded-xl" onClick={run} disabled={!file || running}>
              <Play className="h-4 w-4" /> Run Detection
            </Button>
            <Button variant="outline" className="rounded-xl" onClick={reset} disabled={running}>
              <RotateCcw className="h-4 w-4" /> Reset
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              disabled={!result}
              onClick={() => {
                const c = canvasRef.current;
                if (!c) return;
                const a = document.createElement("a");
                a.download = `detection-${Date.now()}.png`;
                a.href = c.toDataURL("image/png");
                a.click();
              }}
            >
              <Download className="h-4 w-4" /> Download annotated
            </Button>
          </>
        }
      />

      <Panel title="What should I look for?">
        <div className="space-y-1.5">
          <Label htmlFor="classes">Classes (comma separated)</Label>
          <Input
            id="classes"
            value={classes}
            onChange={(e) => setClasses(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && run()}
            placeholder="e.g. elephant, tiger, leopard"
            className="rounded-xl"
            maxLength={500}
          />
          <p className="text-[11px] text-muted-foreground">
            Only these names are searched — nothing is added. Leave empty to use the standard model.
          </p>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="camera">Camera / location</Label>
            <select
              id="camera"
              value={cameraId}
              onChange={(e) => setCameraId(e.target.value)}
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
            >
              <option value={NO_CAMERA}>No camera (manual upload)</option>
              {cameras.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2 pb-2">
            <Switch id="neutral" checked={showNeutral} onCheckedChange={setShowNeutral} />
            <Label htmlFor="neutral" className="text-sm">
              Show non-threat finds
            </Label>
          </div>
        </div>
        {config && (
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <span className="text-muted-foreground">Alarm sounds for:</span>
            {config.threats.map((t) => (
              <span
                key={t.key}
                className="inline-flex items-center gap-1.5 rounded-full border border-border/60 px-2.5 py-1"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: LEVEL_COLOR[t.level] }}
                />
                {t.label}
              </span>
            ))}
          </div>
        )}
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
          <Panel title="Image" subtitle={file?.name}>
            <div className="relative">
              {result ? (
                <DetectionImage
                  src={preview}
                  detections={result.detections}
                  showNeutral={showNeutral}
                  canvasRef={canvasRef}
                />
              ) : (
                <img src={preview} alt="Uploaded" className="block h-auto w-full rounded-xl" />
              )}
              {running && (
                <div className="absolute inset-0 grid place-items-center rounded-xl bg-background/60">
                  <LoadingSpinner label="Searching… (first run loads the model)" />
                </div>
              )}
            </div>
          </Panel>

          <div className="space-y-3">
            {result && (
              <Panel>
                {result.threat ? (
                  <div className="space-y-3">
                    <div
                      className="flex items-center gap-3 rounded-xl p-3 text-white"
                      style={{ background: LEVEL_COLOR[result.threat.level] }}
                    >
                      <Siren className="h-6 w-6 shrink-0" />
                      <div>
                        <p className="text-xs font-bold tracking-widest uppercase">
                          {result.threat.level} threat
                        </p>
                        <p className="text-lg font-semibold">{countsText(result.threat.counts)}</p>
                      </div>
                    </div>
                    {reportLink}
                  </div>
                ) : (
                  <div className="flex items-center gap-3 rounded-xl border border-success/30 bg-success/10 p-3 text-success">
                    <ShieldCheck className="h-6 w-6" />
                    <div>
                      <p className="font-semibold">No threat animals</p>
                      <p className="text-xs opacity-80">
                        No threat animal above its alert threshold.
                      </p>
                    </div>
                  </div>
                )}
                {!result.threat && <div className="mt-3">{reportLink}</div>}
              </Panel>
            )}

            {result && (
              <Panel
                title="Detections"
                subtitle={`${threats.length} threat · ${others.length} other`}
              >
                <ul className="space-y-2 text-sm">
                  {threats.map((d, i) => (
                    <li
                      key={`t${i}`}
                      className="flex items-center justify-between rounded-xl border border-border/60 px-3 py-2"
                    >
                      <span className="flex items-center gap-2">
                        {d.level && <LevelBadge level={d.level} />}
                        {d.threatLabel}
                        {d.className.toLowerCase() !== d.threatLabel?.toLowerCase() && (
                          <span className="text-xs text-muted-foreground">({d.className})</span>
                        )}
                      </span>
                      <span className="font-mono text-xs">{(d.confidence * 100).toFixed(1)}%</span>
                    </li>
                  ))}
                  {others.map((d, i) => (
                    <li
                      key={`o${i}`}
                      className="flex items-center justify-between rounded-xl border border-dashed border-border/60 px-3 py-2 text-muted-foreground"
                    >
                      <span>{d.className}</span>
                      <span className="font-mono text-xs">{(d.confidence * 100).toFixed(1)}%</span>
                    </li>
                  ))}
                  {!result.detections.length && (
                    <li className="text-muted-foreground">Nothing detected.</li>
                  )}
                </ul>
                <p className="mt-3 text-[11px] text-muted-foreground">
                  Grey = not a threat animal, or below its alert threshold (no alarm). Searched:{" "}
                  {result.prompt.length ? result.prompt.join(", ") : "standard model"}. Engine:{" "}
                  {result.engine}.
                </p>
              </Panel>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
