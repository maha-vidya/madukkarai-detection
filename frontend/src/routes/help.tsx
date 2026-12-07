import { createFileRoute } from "@tanstack/react-router";
import { BookOpen, Command, FileText, Info } from "lucide-react";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export const Route = createFileRoute("/help")({
  head: () => ({
    meta: [
      { title: "Help & Documentation | ASTROX AI" },
      {
        name: "description",
        content:
          "FAQ, user guide, keyboard shortcuts and documentation for the ASTROX AI drone detection dashboard.",
      },
      { property: "og:title", content: "Help & Documentation | ASTROX AI" },
      {
        property: "og:description",
        content: "Guides, shortcuts and FAQ for operating the ASTROX detection console.",
      },
    ],
  }),
  component: HelpPage,
});

const faqs = [
  {
    q: "How do I connect the FastAPI backend?",
    a: "Set VITE_API_BASE_URL in your environment file. The dashboard reads it in src/lib/api.ts and every endpoint call inherits that base URL.",
  },
  {
    q: "Which model powers detection?",
    a: "YOLO11 (n/s/m/x variants). Select the deployed weights under Settings → Model settings; the backend must expose the matching checkpoint.",
  },
  {
    q: "Why is my FPS low?",
    a: "Reduce input resolution, enable TensorRT FP16, or lower the confidence threshold sampling rate. GPU utilisation above 90% usually indicates a resolution bottleneck.",
  },
  {
    q: "Can I export detections?",
    a: "Yes — the detection table exports CSV, and history records export a full JSON bundle including bounding boxes.",
  },
];

const shortcuts = [
  ["S", "Start / stop camera"],
  ["P", "Pause or resume detection"],
  ["F", "Toggle fullscreen feed"],
  ["C", "Capture frame"],
  ["R", "Toggle recording"],
  ["/", "Focus global search"],
  ["T", "Toggle theme"],
  ["?", "Open this help page"],
];

function HelpPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        title="Help & Documentation"
        description="Everything you need to operate the ASTROX detection console."
      />

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Frequently asked questions">
          <Accordion type="single" collapsible className="w-full">
            {faqs.map((f, i) => (
              <AccordionItem key={f.q} value={`item-${i}`}>
                <AccordionTrigger className="text-left text-sm">{f.q}</AccordionTrigger>
                <AccordionContent className="text-sm text-muted-foreground">{f.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </Panel>

        <Panel title="Keyboard shortcuts" delay={0.06}>
          <ul className="space-y-2">
            {shortcuts.map(([key, action]) => (
              <li
                key={key}
                className="flex items-center justify-between rounded-2xl border border-border/60 bg-background/30 px-3 py-2 text-sm"
              >
                <span>{action}</span>
                <kbd className="rounded-md border border-border/70 px-2 py-0.5 font-mono text-xs">
                  {key}
                </kbd>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="User guide" delay={0.1}>
          <ol className="space-y-3 text-sm text-muted-foreground">
            <li className="flex gap-3">
              <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              Configure the backend endpoint and model in Settings before your first run.
            </li>
            <li className="flex gap-3">
              <Command className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              Use Live Webcam for continuous surveillance, or Image/Video pages for forensic review.
            </li>
            <li className="flex gap-3">
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              Export detections as CSV and archive mission runs from Detection History.
            </li>
          </ol>
        </Panel>

        <Panel title="About the project" delay={0.14}>
          <div className="space-y-3 text-sm text-muted-foreground">
            <p className="flex gap-3">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              ASTROX AI is an aerial threat detection console designed for real-time UAV
              identification using a YOLO11 inference backend served over FastAPI.
            </p>
            <dl className="grid grid-cols-2 gap-3">
              {[
                ["Version", "1.0.0"],
                ["Model", "YOLO11-x"],
                ["Frontend", "React + Vite + TS"],
                ["License", "Internal use"],
              ].map(([k, v]) => (
                <div key={k} className="rounded-2xl border border-border/60 bg-background/30 p-3">
                  <dt className="text-[10px] tracking-[0.14em] uppercase">{k}</dt>
                  <dd className="mt-1 font-mono text-xs text-foreground">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Panel>
      </div>
    </div>
  );
}