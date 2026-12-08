import { useEffect, useRef, useState } from "react";
import { Check, Mail, MessageCircle, Pencil, Plus, Smartphone, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/ui-kit/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  apiError,
  threatApi,
  type NotificationChannels,
  type ThreatDef,
  type ThreatLevel,
} from "@/api/threat";
import { LEVELS, LEVEL_COLOR, LEVEL_LABEL, levelBadgeClass } from "@/lib/threat-ui";
import { cn } from "@/lib/utils";

/** Same limit as the backend (YOLOE is given one search word per switched-on rule). */
const MAX_ACTIVE = 20;

/** A rule while it is being typed: names are comma-separated text. */
interface Draft {
  label: string;
  prompts: string;
  minCount: number;
  level: ThreatLevel;
  minConfidence: number;
}

const EMPTY: Draft = { label: "", prompts: "", minCount: 1, level: "high", minConfidence: 0.4 };

const split = (s: string) =>
  s
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);

const toDraft = (t: ThreatDef): Draft => ({
  label: t.label,
  prompts: t.prompts.join(", "),
  minCount: t.minCount ?? 1,
  level: t.level,
  minConfidence: t.minConfidence,
});

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "") || "animal";

/** "Alerts HIGH when 2 or more Elephant at ≥ 40% confidence" */
function ruleSentence(r: Pick<Draft, "label" | "minCount" | "level" | "minConfidence">) {
  const who = r.label.trim() || "…";
  const many = r.minCount > 1 ? `${r.minCount} or more ${who}` : `a ${who}`;
  return `Alerts ${LEVEL_LABEL[r.level].toUpperCase()} when ${many} ${r.minCount > 1 ? "are" : "is"} seen at ≥ ${Math.round(r.minConfidence * 100)}% confidence`;
}

function checkDraft(d: Draft): string | null {
  if (!d.label.trim()) return "Give the animal a name.";
  if (!Number.isInteger(d.minCount) || d.minCount < 1 || d.minCount > 50)
    return "Count must be a whole number from 1 to 50.";
  return null;
}

/** Fields shared by the "new rule" form and inline editing. */
function RuleFields({
  draft,
  onChange,
  idPrefix,
}: {
  draft: Draft;
  onChange: (d: Draft) => void;
  idPrefix: string;
}) {
  const set = (p: Partial<Draft>) => onChange({ ...draft, ...p });
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.6fr_0.7fr_0.9fr_1.3fr]">
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-label`}>Animal</Label>
        <Input
          id={`${idPrefix}-label`}
          value={draft.label}
          onChange={(e) => set({ label: e.target.value })}
          placeholder="Elephant"
          className="rounded-lg"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-prompts`}>Search names (comma-separated)</Label>
        <Input
          id={`${idPrefix}-prompts`}
          value={draft.prompts}
          onChange={(e) => set({ prompts: e.target.value })}
          placeholder={draft.label ? draft.label.toLowerCase() : "elephant, wild elephant"}
          className="rounded-lg"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-count`}>Count ≥</Label>
        <Input
          id={`${idPrefix}-count`}
          type="number"
          min={1}
          max={50}
          step={1}
          value={draft.minCount}
          onChange={(e) => set({ minCount: Math.trunc(Number(e.target.value)) })}
          className="rounded-lg font-mono"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-level`}>Level</Label>
        <select
          id={`${idPrefix}-level`}
          value={draft.level}
          onChange={(e) => set({ level: e.target.value as ThreatLevel })}
          className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm font-semibold"
          style={{ color: LEVEL_COLOR[draft.level] }}
        >
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {LEVEL_LABEL[l]}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-conf`}>Min. confidence</Label>
        <div className="flex h-10 items-center gap-2">
          <input
            id={`${idPrefix}-conf`}
            type="range"
            min={0.05}
            max={0.9}
            step={0.01}
            value={draft.minConfidence}
            onChange={(e) => set({ minConfidence: Number(e.target.value) })}
            className="w-full accent-[var(--primary)]"
          />
          <span className="w-10 shrink-0 font-mono text-xs">
            {Math.round(draft.minConfidence * 100)}%
          </span>
        </div>
      </div>
    </div>
  );
}

export function ThreatSettingsPanel() {
  const [rules, setRules] = useState<ThreatDef[] | null>(null);
  const [channels, setChannels] = useState<NotificationChannels | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [editing, setEditing] = useState<{ key: string; draft: Draft } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // Saves run one after another so quick toggles never overwrite each other.
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    threatApi
      .getConfig()
      .then(({ data }) => {
        setRules(data.config.threats);
        setChannels(data.notifications);
      })
      .catch((e) => toast.error(apiError(e, "Could not load alert rules")));
  }, []);

  /** Save the whole rule list now. Rolls back and explains if the server refuses. */
  const persist = (next: ThreatDef[], busyKey: string, done: string) => {
    const before = rules;
    setRules(next);
    setBusy(busyKey);
    const run = async () => {
      try {
        const { data } = await threatApi.saveConfig({ threats: next });
        setRules(data.config.threats);
        toast.success(done);
        if (data.warning) toast.warning(data.warning);
        return true;
      } catch (e) {
        setRules(before);
        toast.error(apiError(e, "Could not save the rule"));
        return false;
      } finally {
        setBusy(null);
      }
    };
    const p = queue.current.then(run);
    queue.current = p;
    return p;
  };

  const activeCount = rules?.filter((r) => r.enabled !== false).length ?? 0;

  const fromDraft = (d: Draft, key: string, enabled: boolean): ThreatDef => {
    const prompts = split(d.prompts);
    return {
      key,
      label: d.label.trim(),
      level: d.level,
      minConfidence: Number(d.minConfidence),
      minCount: d.minCount,
      enabled,
      prompts: prompts.length ? prompts : [d.label.trim().toLowerCase()],
    };
  };

  const addRule = async () => {
    if (!rules) return;
    const err = checkDraft(draft);
    if (err) return void toast.error(err);
    if (activeCount >= MAX_ACTIVE)
      return void toast.error(`At most ${MAX_ACTIVE} rules can be switched on.`);
    let key = slug(draft.label);
    for (let i = 2; rules.some((r) => r.key === key); i++) key = `${slug(draft.label)}_${i}`;
    const ok = await persist(
      [...rules, fromDraft(draft, key, true)],
      "new",
      `Rule added — now detecting ${draft.label.trim()}`,
    );
    if (ok) setDraft(EMPTY);
  };

  const toggle = (r: ThreatDef, on: boolean) => {
    if (!rules) return;
    if (!on && activeCount <= 1) return void toast.error("Keep at least one rule switched on.");
    if (on && activeCount >= MAX_ACTIVE)
      return void toast.error(`At most ${MAX_ACTIVE} rules can be switched on.`);
    void persist(
      rules.map((x) => (x.key === r.key ? { ...x, enabled: on } : x)),
      r.key,
      on ? `${r.label} rule on — detecting it again` : `${r.label} rule off — no longer detected`,
    );
  };

  const saveEdit = async () => {
    if (!rules || !editing) return;
    const err = checkDraft(editing.draft);
    if (err) return void toast.error(err);
    const old = rules.find((r) => r.key === editing.key);
    const ok = await persist(
      rules.map((x) =>
        x.key === editing.key ? fromDraft(editing.draft, x.key, x.enabled !== false) : x,
      ),
      editing.key,
      `${editing.draft.label.trim() || old?.label} rule updated`,
    );
    if (ok) setEditing(null);
  };

  const remove = (r: ThreatDef) => {
    if (!rules) return;
    setConfirmDelete(null);
    if (r.enabled !== false && activeCount <= 1)
      return void toast.error("Keep at least one rule switched on.");
    void persist(
      rules.filter((x) => x.key !== r.key),
      r.key,
      `${r.label} rule deleted`,
    );
  };

  return (
    <div className="space-y-4">
      <Panel
        title="New rule"
        subtitle="Each switched-on rule is one animal YOLOE looks for. Changes apply to the next frame scanned."
      >
        <RuleFields draft={draft} onChange={setDraft} idPrefix="new" />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border/70 bg-background/40 px-3 py-2.5">
          <p className="text-sm">
            <span className="text-muted-foreground">Preview: </span>
            <span className="font-medium">{ruleSentence(draft)}</span>
          </p>
          <Button className="rounded-xl" onClick={addRule} disabled={!rules || busy === "new"}>
            <Plus className="h-4 w-4" /> {busy === "new" ? "Adding…" : "Add rule"}
          </Button>
        </div>
      </Panel>

      <Panel
        title="Configured rules"
        subtitle={
          rules
            ? `${activeCount} of ${rules.length} switched on · detects only: ${
                rules
                  .filter((r) => r.enabled !== false)
                  .map((r) => r.label)
                  .join(", ") || "nothing"
              }`
            : "Loading…"
        }
      >
        <ul className="space-y-2">
          {rules?.map((r) => {
            const on = r.enabled !== false;
            const isEditing = editing?.key === r.key;
            return (
              <li
                key={r.key}
                className={cn(
                  "rounded-xl border border-border/60 p-3 transition-opacity",
                  !on && !isEditing && "opacity-60",
                )}
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <RuleFields
                      draft={editing.draft}
                      onChange={(d) => setEditing({ key: r.key, draft: d })}
                      idPrefix={`edit-${r.key}`}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium">{ruleSentence(editing.draft)}</p>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="rounded-lg"
                          onClick={() => setEditing(null)}
                        >
                          <X className="h-4 w-4" /> Cancel
                        </Button>
                        <Button
                          size="sm"
                          className="rounded-lg"
                          onClick={saveEdit}
                          disabled={busy === r.key}
                        >
                          <Check className="h-4 w-4" /> Save rule
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <Switch
                      checked={on}
                      disabled={busy === r.key}
                      onCheckedChange={(v) => toggle(r, v)}
                      aria-label={`${on ? "Switch off" : "Switch on"} the ${r.label} rule`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{r.label}</span>
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase",
                            levelBadgeClass(r.level),
                          )}
                        >
                          {LEVEL_LABEL[r.level]}
                        </span>
                        {!on && (
                          <span className="text-xs text-muted-foreground">Off — not detected</span>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground">{ruleSentence(r)}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        Searches for “{r.prompts[0]}”
                        {r.prompts.length > 1 && ` · also counts: ${r.prompts.slice(1).join(", ")}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {confirmDelete === r.key ? (
                        <>
                          <Button
                            size="sm"
                            variant="destructive"
                            className="rounded-lg"
                            onClick={() => remove(r)}
                          >
                            Delete
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="rounded-lg"
                            onClick={() => setConfirmDelete(null)}
                          >
                            Keep
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Edit the ${r.label} rule`}
                            onClick={() => setEditing({ key: r.key, draft: toDraft(r) })}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Delete the ${r.label} rule`}
                            onClick={() => setConfirmDelete(r.key)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">
          Lower confidence catches more animals but gives more false alarms. Below the count, the
          animal is still boxed on screen but no alarm is raised.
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
