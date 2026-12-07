import { useState } from "react";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiError, streamApi } from "@/api/threat";

/** The drone / gimbal camera's RTSP address (saved on the server, admin only). */
export function DroneAddress({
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
