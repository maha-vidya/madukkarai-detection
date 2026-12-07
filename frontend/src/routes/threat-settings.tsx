import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Mail, MessageCircle, Plus, RotateCcw, Save, Smartphone, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  apiError,
  threatApi,
  type NotificationChannels,
  type ThreatConfig,
  type ThreatDef,
  type ThreatLevel,
} from "@/api/threat";
import { LEVELS, LEVEL_COLOR, LEVEL_LABEL } from "@/lib/threat-ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/threat-settings")({
  head: () => ({
    meta: [
      { title: "Threat Settings | Madukkarai Animal Threat Watch" },
      {
        name: "description",
        content: "Animals, threat levels, confidence thresholds and alert channels.",
      },
    ],
  }),
  component: ThreatSettingsPage,
});

// Prompts are edited as comma-separated text and parsed on save.
type Row = Omit<ThreatDef, "prompts"> & { prompts: string };

const toRows = (c: ThreatConfig): Row[] =>
  c.threats.map((t) => ({ ...t, prompts: t.prompts.join(", ") }));
const split = (s: string) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

function ThreatSettingsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [lookalikes, setLookalikes] = useState("");
  const [channels, setChannels] = useState<NotificationChannels | null>(null);
  const [original, setOriginal] = useState<ThreatConfig | null>(null);
  const [saving, setSaving] = useState(false);

  const apply = (c: ThreatConfig) => {
    setOriginal(c);
    setRows(toRows(c));
    setLookalikes(c.lookalikes.join(", "));
  };

  useEffect(() => {
    threatApi
      .getConfig()
      .then(({ data }) => {
        apply(data.config);
        setChannels(data.notifications);
      })
      .catch((e) => toast.error(apiError(e, "Could not load settings")));
  }, []);

  const set = (i: number, patch: Partial<Row>) =>
    setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const save = async () => {
    setSaving(true);
    try {
      const config: ThreatConfig = {
        threats: rows.map((r) => ({
          ...r,
          key: r.key || r.label.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
          minConfidence: Number(r.minConfidence),
          prompts: split(r.prompts),
        })),
        lookalikes: split(lookalikes),
      };
      const { data } = await threatApi.saveConfig(config);
      apply(data.config);
      toast.success("Threat settings saved");
      if (data.warning) toast.warning(data.warning);
    } catch (e) {
      toast.error(apiError(e, "Could not save"));
    } finally {
      setSaving(false);
    }
  };

  const promptCount =
    rows.reduce((n, r) => n + split(r.prompts).length, 0) + split(lookalikes).length;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Threat Settings"
        description="Which animals raise alerts, how serious each one is, and how confident YOLOE must be."
        actions={
          <>
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => original && apply(original)}
              disabled={saving}
            >
              <RotateCcw className="h-4 w-4" /> Undo changes
            </Button>
            <Button className="rounded-xl" onClick={save} disabled={saving || !rows.length}>
              <Save className="h-4 w-4" /> Save
            </Button>
          </>
        }
      />

      <Panel
        title="Threat animals"
        subtitle="Search names: YOLOE looks for each name; several names for one animal help (e.g. boar, hog)."
        actions={
          <Button
            size="sm"
            variant="outline"
            className="rounded-lg"
            onClick={() =>
              setRows([
                ...rows,
                { key: "", label: "", level: "medium", minConfidence: 0.3, prompts: "" },
              ])
            }
          >
            <Plus className="h-4 w-4" /> Add animal
          </Button>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs text-muted-foreground uppercase">
              <tr>
                <th className="pb-2 font-medium">Animal</th>
                <th className="pb-2 font-medium">Level</th>
                <th className="pb-2 font-medium">Min. confidence</th>
                <th className="pb-2 font-medium">Search names (comma-separated)</th>
                <th />
              </tr>
            </thead>
            <tbody className="align-top">
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-border/50">
                  <td className="py-2 pr-2">
                    <Input
                      value={r.label}
                      onChange={(e) => set(i, { label: e.target.value })}
                      className="rounded-lg"
                      placeholder="Sloth bear"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <select
                      value={r.level}
                      onChange={(e) => set(i, { level: e.target.value as ThreatLevel })}
                      className="h-10 rounded-lg border border-input bg-background px-2 text-sm font-semibold"
                      style={{ color: LEVEL_COLOR[r.level] }}
                    >
                      {LEVELS.map((l) => (
                        <option key={l} value={l}>
                          {LEVEL_LABEL[l]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2 pr-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0.05}
                        max={0.9}
                        step={0.01}
                        value={r.minConfidence}
                        onChange={(e) => set(i, { minConfidence: Number(e.target.value) })}
                        className="w-28 accent-[var(--primary)]"
                        aria-label={`Minimum confidence for ${r.label}`}
                      />
                      <span className="w-10 font-mono text-xs">
                        {Math.round(r.minConfidence * 100)}%
                      </span>
                    </div>
                  </td>
                  <td className="py-2 pr-2">
                    <Input
                      value={r.prompts}
                      onChange={(e) => set(i, { prompts: e.target.value })}
                      className="rounded-lg"
                      placeholder="sloth bear, bear"
                    />
                  </td>
                  <td className="py-2">
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => setRows(rows.filter((_, j) => j !== i))}
                      aria-label="Remove"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Lower confidence = catches more animals but more false alarms. Defaults were tuned on
          sample photos; check them against real Madukkarai footage.
        </p>
      </Panel>

      <Panel
        title="Harmless look-alikes"
        subtitle="Also sent to YOLOE so similar animals get their own name instead of being mistaken for a threat. Never alerted."
      >
        <Input
          value={lookalikes}
          onChange={(e) => setLookalikes(e.target.value)}
          className="rounded-xl"
        />
        <p
          className={cn(
            "mt-2 text-xs",
            promptCount > 20 ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {promptCount}/20 names in total
          {promptCount > 20 && " — the extra look-alikes will be dropped"}.
        </p>
      </Panel>

      {channels && (
        <Panel
          title="Alert channels"
          subtitle="Configured on the server in the backend .env file (see README)."
        >
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                ["email", "Email", Mail],
                ["sms", "SMS", Smartphone],
                ["whatsapp", "WhatsApp", MessageCircle],
              ] as const
            ).map(([k, label, Icon]) => (
              <div
                key={k}
                className="flex items-center gap-3 rounded-xl border border-border/60 p-3"
              >
                <Icon
                  className={cn("h-5 w-5", channels[k] ? "text-success" : "text-muted-foreground")}
                />
                <div>
                  <p className="font-medium">{label}</p>
                  <p className="text-xs text-muted-foreground">
                    {channels[k] ? "Enabled" : "Not configured"}
                  </p>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Sent for <b>{LEVEL_LABEL[channels.minLevel]}</b> level and above. The same animal at the
            same camera is not re-sent within {channels.cooldownMinutes} minutes. Every alert is
            always logged and shown on the dashboard.
          </p>
        </Panel>
      )}
    </div>
  );
}
