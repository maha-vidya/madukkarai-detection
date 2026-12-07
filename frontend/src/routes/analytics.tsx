import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { Button } from "@/components/ui/button";
import {
  accuracyTrend,
  confidenceHistogram,
  detectionOverTime,
  fpsSeries,
  heatmapCells,
  objectDistribution,
} from "@/lib/mock-data";

export const Route = createFileRoute("/analytics")({
  head: () => ({
    meta: [
      { title: "Detection Analytics | ASTROX AI" },
      {
        name: "description",
        content:
          "Analyze drone detection trends, class distribution, confidence histograms, FPS and model accuracy over time.",
      },
      { property: "og:title", content: "Detection Analytics | ASTROX AI" },
      {
        property: "og:description",
        content: "Detection trends, class distribution and model performance analytics.",
      },
    ],
  }),
  component: AnalyticsPage,
});

const ranges = ["Today", "Week", "Month", "Custom Range"];
const tooltipStyle = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: 12,
};

function AnalyticsPage() {
  const [range, setRange] = useState("Week");

  return (
    <div className="space-y-4">
      <PageHeader
        title="Analytics"
        description="Aggregated detection performance across the surveillance network."
        actions={ranges.map((r) => (
          <Button
            key={r}
            variant={r === range ? "default" : "outline"}
            className="rounded-xl"
            onClick={() => setRange(r)}
          >
            {r}
          </Button>
        ))}
      />

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Detection count over time" subtitle={range}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={detectionOverTime}>
                <defs>
                  <linearGradient id="aDet" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.55} />
                    <stop offset="100%" stopColor="#3B82F6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis stroke="var(--muted-foreground)" fontSize={11} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area dataKey="detections" stroke="#3B82F6" fill="url(#aDet)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Object distribution" delay={0.06}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={objectDistribution}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={55}
                  outerRadius={95}
                  paddingAngle={3}
                >
                  {objectDistribution.map((d) => (
                    <Cell key={d.name} fill={d.color} stroke="transparent" />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-xs">
            {objectDistribution.map((d) => (
              <span key={d.name} className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: d.color }} />
                {d.name}
              </span>
            ))}
          </div>
        </Panel>

        <Panel title="Confidence histogram" delay={0.1}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={confidenceHistogram}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="bucket" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis stroke="var(--muted-foreground)" fontSize={11} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--muted)", opacity: 0.3 }} />
                <Bar dataKey="count" fill="#06B6D4" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="FPS & inference time" delay={0.14}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={fpsSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis stroke="var(--muted-foreground)" fontSize={11} />
                <Tooltip contentStyle={tooltipStyle} />
                <Line dataKey="fps" stroke="#3B82F6" strokeWidth={2} dot={false} />
                <Line dataKey="inference" stroke="#06B6D4" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Top detected classes" delay={0.18}>
          <div className="space-y-3">
            {objectDistribution.map((d) => (
              <div key={d.name}>
                <div className="flex items-center justify-between text-xs">
                  <span>{d.name}</span>
                  <span className="font-mono text-muted-foreground">{d.value}</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted/50">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${(d.value / 412) * 100}%`, background: d.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Accuracy trend" delay={0.22}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={accuracyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis domain={[75, 100]} stroke="var(--muted-foreground)" fontSize={11} />
                <Tooltip contentStyle={tooltipStyle} />
                <Line dataKey="accuracy" stroke="#22C55E" strokeWidth={2} dot={false} />
                <Line dataKey="recall" stroke="#EAB308" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel title="Detection heatmap" subtitle="Spatial density across the frame grid" delay={0.26}>
        <div className="grid grid-cols-12 gap-1.5">
          {heatmapCells.map((c) => (
            <div
              key={c.id}
              title={`density ${c.value}`}
              className="aspect-square rounded-md"
              style={{ background: `oklch(0.7 0.16 220 / ${0.08 + c.value * 0.85})` }}
            />
          ))}
        </div>
      </Panel>
    </div>
  );
}