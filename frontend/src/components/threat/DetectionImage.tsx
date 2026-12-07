import { useEffect, useRef } from "react";
import type { ClassifiedDetection } from "@/api/threat";
import { drawDetections } from "@/lib/draw-detections";

/**
 * Image with detection boxes: threats in their level colour (thick),
 * everything else in grey (thin, optional).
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
      drawDetections(ctx, detections, {
        unit: Math.max(2, Math.round(img.naturalWidth / 400)),
        showNeutral,
      });
    };
    img.src = src;
  }, [src, detections, showNeutral, ref]);

  return <canvas ref={ref} className="block h-auto w-full rounded-xl" />;
}
