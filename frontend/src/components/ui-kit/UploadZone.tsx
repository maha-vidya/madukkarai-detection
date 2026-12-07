import { useCallback, useRef, useState } from "react";
import { motion } from "framer-motion";
import { UploadCloud } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function UploadZone({
  accept,
  hint,
  onFile,
  allowPaste,
}: {
  accept: string;
  hint: string;
  onFile: (file: File) => void;
  allowPaste?: boolean;
}) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handlePaste = useCallback(async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (type) {
          const blob = await item.getType(type);
          onFile(new File([blob], "pasted-image.png", { type }));
          return;
        }
      }
    } catch {
      /* clipboard permission denied */
    }
  }, [onFile]);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) onFile(file);
      }}
      className={cn(
        "glass-panel grid place-items-center rounded-3xl border-2 border-dashed px-6 py-14 text-center transition-colors",
        dragging ? "border-accent bg-accent/5" : "border-border/70",
      )}
    >
      <span className="grid h-14 w-14 place-items-center rounded-2xl border border-accent/25 bg-accent/10 text-accent">
        <UploadCloud className="h-6 w-6" />
      </span>
      <p className="mt-4 text-sm font-medium">Drag &amp; drop your file here</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button className="rounded-xl" onClick={() => inputRef.current?.click()}>
          Browse file
        </Button>
        {allowPaste ? (
          <Button variant="outline" className="rounded-xl" onClick={handlePaste}>
            Paste image
          </Button>
        ) : null}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
        }}
      />
    </motion.div>
  );
}
