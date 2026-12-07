import { createFileRoute } from "@tanstack/react-router";
import { RotateCcw, Save } from "lucide-react";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { DEFAULT_API_BASE_URL, getApiBaseUrl } from "@/lib/api";
import { toast } from "sonner";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings | ASTROX AI" },
      {
        name: "description",
        content:
          "Configure model, backend, camera, notification and appearance settings for the ASTROX detection pipeline.",
      },
      { property: "og:title", content: "Settings | ASTROX AI" },
      {
        property: "og:description",
        content: "Model, backend, camera and appearance configuration.",
      },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { settings, updateSettings, resetSettings } = useAppStore();
  const backendStatus = useAppStore((s) => s.backendStatus);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings"
        description="Runtime configuration for the YOLO11 detection service."
        actions={
          <>
            <Button
              className="rounded-xl"
              onClick={() => {
                updateSettings({ apiEndpoint: settings.apiEndpoint });
                toast.success(`Settings saved · API endpoint ${getApiBaseUrl()}`);
              }}
            >
              <Save className="h-4 w-4" /> Save
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => {
                resetSettings();
                toast("Settings restored to defaults");
              }}
            >
              <RotateCcw className="h-4 w-4" /> Reset
            </Button>
          </>
        }
      />

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Model settings">
          <div className="space-y-5">
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Model version</Label>
              <Select
                value={settings.modelVersion}
                onValueChange={(v) => updateSettings({ modelVersion: v })}
              >
                <SelectTrigger className="rounded-xl bg-background/40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["YOLO11-n", "YOLO11-s", "YOLO11-m", "YOLO11-x"].map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <Label className="text-muted-foreground">Confidence threshold</Label>
                <span className="font-mono">{settings.confidence.toFixed(2)}</span>
              </div>
              <Slider
                value={[settings.confidence * 100]}
                max={100}
                onValueChange={(v) => updateSettings({ confidence: v[0] / 100 })}
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <Label className="text-muted-foreground">IOU threshold</Label>
                <span className="font-mono">{settings.iou.toFixed(2)}</span>
              </div>
              <Slider
                value={[settings.iou * 100]}
                max={100}
                onValueChange={(v) => updateSettings({ iou: v[0] / 100 })}
              />
            </div>
          </div>
        </Panel>

        <Panel title="Backend settings" delay={0.06}>
          <div className="space-y-5">
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">API endpoint</Label>
              <Input
                value={settings.apiEndpoint}
                onChange={(e) => updateSettings({ apiEndpoint: e.target.value })}
                className="rounded-xl bg-background/40 font-mono text-sm"
              />
              <p className="font-mono text-[10px] text-muted-foreground">
                Default from VITE_API_BASE_URL ({DEFAULT_API_BASE_URL}) · status: {backendStatus}
              </p>
            </div>
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Inference device</Label>
              <Select value={settings.device} onValueChange={(v) => updateSettings({ device: v })}>
                <SelectTrigger className="rounded-xl bg-background/40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["CUDA:0", "CUDA:1", "CPU", "TensorRT"].map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </Panel>

        <Panel title="Camera settings" delay={0.1}>
          <div className="space-y-5">
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Default camera</Label>
              <Select value={settings.camera} onValueChange={(v) => updateSettings({ camera: v })}>
                <SelectTrigger className="rounded-xl bg-background/40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["Front Turret Cam", "Perimeter East", "Sky Watch"].map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Image resolution</Label>
                <Select
                  value={settings.imageResolution}
                  onValueChange={(v) => updateSettings({ imageResolution: v })}
                >
                  <SelectTrigger className="rounded-xl bg-background/40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["640x640", "1280x720", "1920x1080"].map((r) => (
                      <SelectItem key={r} value={r}>
                        {r}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Video resolution</Label>
                <Select
                  value={settings.videoResolution}
                  onValueChange={(v) => updateSettings({ videoResolution: v })}
                >
                  <SelectTrigger className="rounded-xl bg-background/40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["1280x720", "1920x1080", "2560x1440"].map((r) => (
                      <SelectItem key={r} value={r}>
                        {r}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </Panel>

        <Panel title="Notifications" delay={0.14}>
          <div className="space-y-4">
            {[
              ["Desktop notifications", "desktopNotifications"],
              ["Sound alerts", "soundAlerts"],
              ["Email reports", "emailReports"],
            ].map(([label, key]) => (
              <div key={key} className="flex items-center justify-between">
                <Label className="text-sm">{label}</Label>
                <Switch
                  checked={settings[key as "soundAlerts"]}
                  onCheckedChange={(v) => updateSettings({ [key as string]: v })}
                />
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Appearance" delay={0.18} className="lg:col-span-2">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Language</Label>
              <Select
                value={settings.language}
                onValueChange={(v) => updateSettings({ language: v })}
              >
                <SelectTrigger className="rounded-xl bg-background/40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["English", "বাংলা", "Deutsch", "Français"].map((l) => (
                    <SelectItem key={l} value={l}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
