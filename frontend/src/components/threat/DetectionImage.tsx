import { useEffect, useRef } from "react";
import type { ClassifiedDetection } from "@/api/threat";
import { LEVEL_COLOR, NEUTRAL_COLOR } from "@/lib/threat-ui";

/**
 * Image with detection boxes: threats in their level colour (thick),
 * harmless look-alikes in grey (thin, optional).
 */
export function DetectionImage({
  src,
  detections,
  showNeutral = true,
  canvasRef,
}: {
  src: string;
  detections: ClassifiedDetection[];
  showNeutral?: boolean;
  canvasRef?: React.RefObject<HTMLCanvasElement | null>;
}) {
  const own = useRef<HTMLCanvasElement>(null);
  const ref = canvasRef ?? own;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const img = new Image();
    img.onload = () => {
      // Draw at natural size; CSS scales it. Keeps downloads full-resolution.
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      ctx.drawImage(img, 0, 0);
      const unit = Math.max(2, Math.round(img.naturalWidth / 400));
      ctx.font = `bold ${unit * 7}px system-ui, sans-serif`;

      const list = detections.filter((d) => d.isThreat || showNeutral);
      // Neutral first so threats are drawn on top.
      list.sort((a, b) => Number(a.isThreat) - Number(b.isThreat));
      for (const d of list) {
        const [x1, y1, x2, y2] = d.bbox;
        const color = d.isThreat && d.level ? LEVEL_COLOR[d.level] : NEUTRAL_COLOR;
        ctx.lineWidth = d.isThreat ? unit * 1.5 : unit * 0.6;
        ctx.strokeStyle = color;
        ctx.setLineDash(d.isThreat ? [] : [unit * 3, unit * 2]);
        ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
        ctx.setLineDash([]);

        const label = `${d.isThreat ? d.threatLabel : d.className} ${(d.confidence * 100).toFixed(0)}%`;
        const pad = unit * 2;
        const h = unit * 7 + pad * 2;
        const w = ctx.measureText(label).width + pad * 2;
        const ty = y1 - h < 0 ? y1 : y1 - h;
        ctx.fillStyle = color;
        ctx.fillRect(x1, ty, w, h);
        ctx.fillStyle = "#fff";
        ctx.fillText(label, x1 + pad, ty + h - pad - unit);
      }
    };
    img.src = src;
  }, [src, detections, showNeutral, ref]);

  return <canvas ref={ref} className="block h-auto w-full rounded-xl" />;
}
