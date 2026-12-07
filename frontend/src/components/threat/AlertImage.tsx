import { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { alertApi, type ThreatAlert } from "@/api/threat";
import { DetectionImage } from "./DetectionImage";

/** Evidence photo of an alert with its threat boxes (loaded with the auth header). */
export function AlertImage({ alert }: { alert: ThreatAlert }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!alert.hasImage) return;
    let revoked = false;
    let current: string | null = null;
    alertApi
      .imageUrl(alert.id)
      .then((u) => {
        if (revoked) return URL.revokeObjectURL(u);
        current = u;
        setUrl(u);
      })
      .catch(() => setFailed(true));
    return () => {
      revoked = true;
      if (current) URL.revokeObjectURL(current);
    };
  }, [alert.id, alert.hasImage]);

  if (!alert.hasImage || failed) {
    return (
      <div className="grid h-40 place-items-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
        <span className="flex items-center gap-2">
          <ImageOff className="h-4 w-4" /> No image
        </span>
      </div>
    );
  }
  if (!url) return <div className="h-40 animate-pulse rounded-xl bg-muted" />;
  return <DetectionImage src={url} detections={alert.detections} showNeutral={false} />;
}
