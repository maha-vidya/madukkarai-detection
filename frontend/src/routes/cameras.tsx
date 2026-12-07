import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { MapPin, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { apiError, cameraApi, type Camera, type LatLng } from "@/api/threat";
import { ThreatMap } from "@/components/threat/ThreatMap";

export const Route = createFileRoute("/cameras")({
  head: () => ({
    meta: [
      { title: "Cameras | Madukkarai Animal Threat Watch" },
      {
        name: "description",
        content: "Manage camera and drone positions used for alert locations.",
      },
    ],
  }),
  component: CamerasPage,
});

type Draft = Omit<Camera, "_id"> & { _id?: string };

const blank = (loc: LatLng): Draft => ({
  name: "",
  description: "",
  type: "fixed",
  location: loc,
  active: true,
});

function CamerasPage() {
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [center, setCenter] = useState<LatLng | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const { data } = await cameraApi.list();
      setCameras(data.cameras);
      setCenter((c) => c ?? data.mapCenter);
    } catch (e) {
      toast.error(apiError(e, "Could not load cameras"));
      setCenter((c) => c ?? { lat: 10.9037, lng: 76.9618 });
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) return toast.error("Give the camera a name");
    setSaving(true);
    try {
      const { _id, ...body } = draft;
      if (_id) await cameraApi.update(_id, body);
      else await cameraApi.create(body);
      toast.success(_id ? "Camera updated" : "Camera added");
      setDraft(null);
      await load();
    } catch (e) {
      toast.error(apiError(e, "Could not save camera"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (c: Camera) => {
    if (!window.confirm(`Delete camera "${c.name}"? Past alerts keep its name and location.`))
      return;
    try {
      await cameraApi.remove(c._id);
      toast.success("Camera deleted");
      await load();
    } catch (e) {
      toast.error(apiError(e, "Could not delete camera"));
    }
  };

  const setLoc = (k: keyof LatLng, v: string) =>
    draft && setDraft({ ...draft, location: { ...draft.location, [k]: Number(v) } });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Cameras"
        description="Where each camera or drone patrol point is. Alerts from a camera are pinned at its location."
        actions={
          <Button
            className="rounded-xl"
            onClick={() => center && setDraft(blank(center))}
            disabled={!!draft}
          >
            <Plus className="h-4 w-4" /> Add camera
          </Button>
        }
      />
      <div className="grid gap-3 xl:grid-cols-[3fr_2fr]">
        <Panel
          title={draft ? "Click the map to set the camera position" : "Map"}
          subtitle={draft ? `${draft.location.lat}, ${draft.location.lng}` : undefined}
          bodyClassName="p-2 sm:p-3"
        >
          {center && (
            <ThreatMap
              center={center}
              cameras={cameras.filter((c) => c._id !== draft?._id)}
              picked={draft?.location ?? null}
              onPick={(p) => draft && setDraft({ ...draft, location: p })}
              height={480}
              zoom={13}
            />
          )}
        </Panel>

        {draft ? (
          <Panel
            title={draft._id ? "Edit camera" : "New camera"}
            actions={
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setDraft(null)}
                aria-label="Cancel"
              >
                <X className="h-4 w-4" />
              </Button>
            }
          >
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="cam-name">Name</Label>
                <Input
                  id="cam-name"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="e.g. Rail Km 12 – Madukkarai"
                  className="rounded-xl"
                  maxLength={100}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cam-desc">Description</Label>
                <Input
                  id="cam-desc"
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  placeholder="e.g. Thermal camera facing the B-line crossing"
                  className="rounded-xl"
                  maxLength={500}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cam-type">Type</Label>
                <select
                  id="cam-type"
                  value={draft.type}
                  onChange={(e) => setDraft({ ...draft, type: e.target.value as Camera["type"] })}
                  className="h-10 w-full rounded-xl border border-input bg-background px-2 text-sm"
                >
                  <option value="fixed">Fixed</option>
                  <option value="thermal">Thermal</option>
                  <option value="drone">Drone</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cam-lat">Latitude</Label>
                  <Input
                    id="cam-lat"
                    type="number"
                    step="0.000001"
                    value={draft.location.lat}
                    onChange={(e) => setLoc("lat", e.target.value)}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cam-lng">Longitude</Label>
                  <Input
                    id="cam-lng"
                    type="number"
                    step="0.000001"
                    value={draft.location.lng}
                    onChange={(e) => setLoc("lng", e.target.value)}
                    className="rounded-xl"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id="cam-active"
                  checked={draft.active}
                  onCheckedChange={(v) => setDraft({ ...draft, active: v })}
                />
                <Label htmlFor="cam-active">Active</Label>
              </div>
              <Button className="w-full rounded-xl" onClick={save} disabled={saving}>
                <Save className="h-4 w-4" /> {draft._id ? "Save changes" : "Add camera"}
              </Button>
            </div>
          </Panel>
        ) : (
          <Panel title="All cameras" subtitle={`${cameras.length} total`}>
            <ul className="space-y-2">
              {cameras.map((c) => (
                <li
                  key={c._id}
                  className="flex items-center gap-3 rounded-xl border border-border/60 px-3 py-2 text-sm"
                >
                  <MapPin
                    className={c.active ? "h-4 w-4 text-success" : "h-4 w-4 text-muted-foreground"}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{c.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {c.type} · {c.location.lat.toFixed(4)}, {c.location.lng.toFixed(4)}
                      {c.active ? "" : " · inactive"}
                    </p>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => setDraft({ ...c })}
                    aria-label={`Edit ${c.name}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => remove(c)}
                    aria-label={`Delete ${c.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
              {!cameras.length && (
                <li className="text-sm text-muted-foreground">
                  No cameras yet. Click “Add camera”.
                </li>
              )}
            </ul>
          </Panel>
        )}
      </div>
    </div>
  );
}
