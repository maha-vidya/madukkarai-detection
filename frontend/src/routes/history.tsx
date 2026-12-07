import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Download, Radar, Search, Trash2 } from "lucide-react";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { historyRecords, type HistoryRecord } from "@/lib/mock-data";
import { toast } from "sonner";

export const Route = createFileRoute("/history")({
  head: () => ({
    meta: [
      { title: "Detection History | ASTROX AI" },
      {
        name: "description",
        content:
          "Browse, filter and export every archived drone detection run with thumbnails, classes and confidence scores.",
      },
      { property: "og:title", content: "Detection History | ASTROX AI" },
      {
        property: "og:description",
        content: "Searchable archive of past drone detection runs.",
      },
    ],
  }),
  component: HistoryPage,
});

const PAGE_SIZE = 8;

function HistoryPage() {
  const [records, setRecords] = useState<HistoryRecord[]>(historyRecords);
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("all");
  const [page, setPage] = useState(1);

  const filtered = useMemo(
    () =>
      records
        .filter((r) => (source === "all" ? true : r.source === source))
        .filter(
          (r) =>
            r.id.toLowerCase().includes(query.toLowerCase()) ||
            r.classes.join(" ").toLowerCase().includes(query.toLowerCase()),
        ),
    [records, source, query],
  );

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Detection History"
        description={`${filtered.length} archived inference runs`}
      />

      <Panel>
        <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search record ID or class…"
              className="rounded-xl border-border/70 bg-background/40 pl-9"
            />
          </div>
          <Select
            value={source}
            onValueChange={(v) => {
              setSource(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full rounded-xl bg-background/40 sm:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sources</SelectItem>
              <SelectItem value="Webcam">Webcam</SelectItem>
              <SelectItem value="Image">Image</SelectItem>
              <SelectItem value="Video">Video</SelectItem>
              <SelectItem value="Drone Feed">Drone Feed</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="mt-4 overflow-x-auto rounded-2xl border border-border/60">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-muted/40 text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Thumbnail</th>
                <th className="px-4 py-3 text-left font-medium">Date</th>
                <th className="px-4 py-3 text-left font-medium">Time</th>
                <th className="px-4 py-3 text-left font-medium">Detections</th>
                <th className="px-4 py-3 text-left font-medium">Classes</th>
                <th className="px-4 py-3 text-left font-medium">Confidence</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {current.map((r) => (
                <motion.tr
                  key={r.id}
                  layout
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="border-t border-border/50 hover:bg-accent/5"
                >
                  <td className="px-4 py-3">
                    <div className="grid h-10 w-16 place-items-center rounded-lg border border-border/60 bg-background/40 text-muted-foreground">
                      <Radar className="h-4 w-4" />
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{r.date}</td>
                  <td className="px-4 py-3 font-mono text-xs">{r.time}</td>
                  <td className="px-4 py-3 font-mono">{r.count}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {r.classes.map((c) => (
                        <span
                          key={c}
                          className="rounded-full border border-border/70 px-2 py-0.5 text-[11px]"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {(r.confidence * 100).toFixed(0)}%
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="rounded-lg"
                        onClick={() => toast.success(`${r.id} downloaded`)}
                      >
                        <Download className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="rounded-lg text-destructive"
                        onClick={() => {
                          setRecords((rs) => rs.filter((x) => x.id !== r.id));
                          toast(`${r.id} deleted`);
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 grid gap-2 sm:flex sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            Page {page} of {pages}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="rounded-xl"
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              className="rounded-xl"
              disabled={page === pages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </Panel>
    </div>
  );
}