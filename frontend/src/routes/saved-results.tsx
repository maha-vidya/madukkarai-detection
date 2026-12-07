import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Download, FolderOpen, Star, Trash2 } from "lucide-react";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui-kit/StatusBadge";
import { historyRecords } from "@/lib/mock-data";
import { toast } from "sonner";

export const Route = createFileRoute("/saved-results")({
  head: () => ({
    meta: [
      { title: "Saved Results | ASTROX AI" },
      {
        name: "description",
        content:
          "Bookmarked drone detection runs saved for review, export and mission reporting.",
      },
      { property: "og:title", content: "Saved Results | ASTROX AI" },
      {
        property: "og:description",
        content: "Bookmarked detection runs saved for reporting and export.",
      },
    ],
  }),
  component: SavedResultsPage,
});

function SavedResultsPage() {
  const saved = historyRecords.slice(0, 9);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Saved Results"
        description="Detection runs bookmarked for mission reporting."
        actions={<StatusBadge tone="info" label="Archive" value={`${saved.length} items`} />}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {saved.map((r, i) => (
          <motion.article
            key={r.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05, duration: 0.4 }}
            whileHover={{ y: -4 }}
            className="glass-panel overflow-hidden rounded-3xl"
          >
            <div className="grid h-32 place-items-center border-b border-border/60 bg-background/30">
              <FolderOpen className="h-8 w-8 text-accent/70" />
            </div>
            <div className="space-y-3 p-4">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <p className="truncate text-sm font-semibold">{r.id}</p>
                <Star className="h-4 w-4 shrink-0 text-warning" />
              </div>
              <p className="font-mono text-[11px] text-muted-foreground">
                {r.date} · {r.time} · {r.source}
              </p>
              <div className="flex flex-wrap gap-1">
                {r.classes.map((c) => (
                  <span key={c} className="rounded-full border border-border/70 px-2 py-0.5 text-[11px]">
                    {c}
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="flex-1 rounded-xl"
                  onClick={() => toast.success(`${r.id} exported`)}
                >
                  <Download className="h-4 w-4" /> Export
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="rounded-xl text-destructive"
                  onClick={() => toast(`${r.id} removed`)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </motion.article>
        ))}
      </div>
    </div>
  );
}