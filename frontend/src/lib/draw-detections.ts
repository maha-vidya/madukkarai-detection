import type { ClassifiedDetection } from "@/api/threat";
import { LEVEL_COLOR, NEUTRAL_COLOR } from "@/lib/threat-ui";

/**
 * Draw detection boxes on a 2D canvas. Threats: solid, in their level colour.
 * Everything else: thin dashed grey (when showNeutral).
 * `scale` maps detection pixels to canvas pixels; `unit` sets line/text size.
 */
export function drawDetections(
  ctx: CanvasRenderingContext2D,
  detections: ClassifiedDetection[],
  {
    scale = 1,
    unit = 2,
    showNeutral = true,
  }: { scale?: number; unit?: number; showNeutral?: boolean } = {},
) {
  ctx.font = `bold ${unit * 7}px system-ui, sans-serif`;
  const list = detections.filter((d) => d.isThreat || showNeutral);
  // Neutral first so threats are drawn on top.
  list.sort((a, b) => Number(a.isThreat) - Number(b.isThreat));
  for (const d of list) {
    const [x1, y1, x2, y2] = d.bbox.map((v) => v * scale);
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
}
