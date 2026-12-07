import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowUpDown, Download, Search, Trash2 } from "lucide-react";
import type { Detection } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function DetectionTable({
  detections,
  onClear,
}: {
  detections: Detection[];
  onClear?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [desc, setDesc] = useState(true);

  const classes = useMemo(
    () => Array.from(new Set(detections.map((d) => d.className))),
    [detections],
  );

  const rows = useMemo(() => {
    return detections
      .filter((d) => (classFilter === "all" ? true : d.className === classFilter))
      .filter((d) => d.className.toLowerCase().includes(query.trim().toLowerCase()))
      .sort((a, b) => (desc ? b.confidence - a.confidence : a.confidence - b.confidence));
  }, [detections, classFilter, query, desc]);

  const download = () => {
    const header = "class,confidence,time,x1,y1,x2,y2\n";
    const body = rows
      .map((d) => `${d.className},${d.confidence},${d.time},${d.bbox.join(",")}`)
      .join("\n");
    const url = URL.createObjectURL(new Blob([header + body], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "astrox-detections.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search class…"
            className="rounded-xl border-border/70 bg-background/40 pl-9"
          />
        </div>
        <Select value={classFilter} onValueChange={setClassFilter}>
          <SelectTrigger className="w-full rounded-xl bg-background/40 sm:w-44">
            <SelectValue placeholder="Filter class" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All classes</SelectItem>
            {classes.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" className="rounded-xl" onClick={() => setDesc((v) => !v)}>
          <ArrowUpDown className="h-4 w-4" /> Confidence {desc ? "↓" : "↑"}
        </Button>
        <Button variant="outline" className="rounded-xl" onClick={download}>
          <Download className="h-4 w-4" /> Export
        </Button>
        {onClear ? (
          <Button variant="outline" className="rounded-xl text-destructive" onClick={onClear}>
            <Trash2 className="h-4 w-4" /> Clear
          </Button>
        ) : null}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border/60">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-muted/40 text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
            <tr>
              <th className="px-4 py-3 text-left font-medium">Class</th>
              <th className="px-4 py-3 text-left font-medium">Confidence</th>
              <th className="px-4 py-3 text-left font-medium">Time</th>
              <th className="px-4 py-3 text-left font-medium">Bounding box</th>
              <th className="px-4 py-3 text-left font-medium">Color</th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence initial={false}>
              {rows.map((d) => (
                <motion.tr
                  key={d.id}
                  layout
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="border-t border-border/50 transition-colors hover:bg-accent/5"
                >
                  <td className="px-4 py-3 font-medium">{d.className}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted/60">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${d.confidence * 100}%`, background: d.color }}
                        />
                      </div>
                      <span className="font-mono text-xs">{(d.confidence * 100).toFixed(1)}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{d.time}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                    [{d.bbox.join(", ")}]
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className="inline-block h-4 w-8 rounded-md"
                      style={{ background: d.color }}
                    />
                  </td>
                </motion.tr>
              ))}
            </AnimatePresence>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-sm text-muted-foreground">
                  No detections yet — start the camera or run inference.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}