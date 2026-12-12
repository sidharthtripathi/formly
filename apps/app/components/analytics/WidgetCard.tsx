"use client";

import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { toPng } from "html-to-image";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { authedFetch } from "@/lib/api-helpers";
import {
  Pin,
  Trash2,
  Sparkles,
  Download,
  RefreshCw,
  Snowflake,
  Radio,
} from "lucide-react";
import type { CompiledWidgetDataset, QuerySpec } from "@/lib/analytics/compiler";

const CHART_COLORS = ["#6366f1", "#22c55e", "#f59e0b", "#ec4899", "#06b6d4", "#8b5cf6"];

export interface WidgetItem {
  id: string;
  isDraft?: boolean;
  title: string;
  componentType: "MetricCard" | "BarChartCard" | "LineChartCard" | "PieChartCard" | "BreakdownTable";
  querySpec: QuerySpec;
  uiSpec: {
    component?: string;
    props?: { title?: string; subtitle?: string; valueLabel?: string };
  };
  refreshMode: "STATIC" | "SCHEDULED";
  refreshIntervalSec?: number | null;
  cachedSnapshot?: CompiledWidgetDataset | null;
  lastRefreshedAt?: string;
}

interface WidgetCardProps {
  formId: string;
  widget: WidgetItem;
  isRefineTarget?: boolean;
  onPin?: (widget: WidgetItem) => void;
  onDiscard?: (widgetId: string) => void;
  onSelectRefine?: (widget: WidgetItem) => void;
  onUpdateCadence?: (
    widgetId: string,
    refreshMode: "STATIC" | "SCHEDULED",
    refreshIntervalSec?: number
  ) => void;
}

export function WidgetCard({
  formId,
  widget,
  isRefineTarget,
  onPin,
  onDiscard,
  onSelectRefine,
  onUpdateCadence,
}: WidgetCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  const { data: liveResponse, refetch, isFetching } = useQuery({
    queryKey: ["widget-data", formId, widget.id],
    queryFn: () =>
      authedFetch<{ data: CompiledWidgetDataset; lastRefreshedAt: string }>(
        `/api/forms/${formId}/widgets/${widget.id}/data`
      ),
    enabled: !widget.isDraft,
    initialData: widget.cachedSnapshot
      ? {
          data: widget.cachedSnapshot,
          lastRefreshedAt: widget.lastRefreshedAt ?? new Date().toISOString(),
        }
      : undefined,
    refetchInterval:
      !widget.isDraft && widget.refreshMode === "SCHEDULED"
        ? (widget.refreshIntervalSec ?? 300) * 1000
        : false,
  });

  const dataset: CompiledWidgetDataset = liveResponse?.data ??
    widget.cachedSnapshot ?? { rows: [], totalResponses: 0 };

  const handleExportCsv = () => {
    const header = "Label,Value\n";
    const body = dataset.rows
      .map((r) => `"${String(r.label).replace(/"/g, '""')}",${r.value}`)
      .join("\n");
    const blob = new Blob([header + body], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${widget.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPng = async () => {
    if (!cardRef.current) return;
    const dataUrl = await toPng(cardRef.current, { backgroundColor: "#ffffff" });
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `${widget.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
    a.click();
  };

  const renderVisual = () => {
    if (widget.componentType === "MetricCard") {
      const val = dataset.summaryValue ?? dataset.rows[0]?.value ?? dataset.totalResponses;
      return (
        <div className="py-6 flex flex-col justify-center">
          <div className="text-4xl font-bold tracking-tight">{val}</div>
          <p className="text-xs text-muted-foreground mt-1">
            {widget.uiSpec?.props?.valueLabel ?? `Across ${dataset.totalResponses} responses`}
          </p>
        </div>
      );
    }

    if (widget.componentType === "BreakdownTable") {
      return (
        <div className="max-h-56 overflow-auto border rounded-md">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-3 py-2 font-medium">Segment</th>
                <th className="px-3 py-2 font-medium text-right">Value</th>
              </tr>
            </thead>
            <tbody>
              {dataset.rows.map((row, i) => (
                <tr key={`${row.label}-${i}`} className="border-t">
                  <td className="px-3 py-1.5">{row.label}</td>
                  <td className="px-3 py-1.5 text-right font-mono">{row.value}</td>
                </tr>
              ))}
              {dataset.rows.length === 0 && (
                <tr>
                  <td colSpan={2} className="px-3 py-4 text-center text-muted-foreground">
                    No matching data yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      );
    }

    if (widget.componentType === "LineChartCard") {
      return (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={dataset.rows}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Line type="monotone" dataKey="value" stroke="#6366f1" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      );
    }

    if (widget.componentType === "PieChartCard") {
      return (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={dataset.rows}
                dataKey="value"
                nameKey="label"
                cx="50%"
                cy="50%"
                innerRadius={45}
                outerRadius={78}
                paddingAngle={2}
              >
                {dataset.rows.map((_, idx) => (
                  <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
      );
    }

    return (
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={dataset.rows}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Bar dataKey="value" fill="#6366f1" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  };

  return (
    <Card
      ref={cardRef}
      className={isRefineTarget ? "ring-2 ring-primary" : undefined}
    >
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">{widget.title}</CardTitle>
            {widget.uiSpec?.props?.subtitle && (
              <CardDescription className="text-xs mt-0.5">
                {widget.uiSpec.props.subtitle}
              </CardDescription>
            )}
          </div>
          <div className="flex items-center gap-1">
            {widget.isDraft && onPin && (
              <Button size="sm" variant="default" className="h-7 text-xs gap-1" onClick={() => onPin(widget)}>
                <Pin className="w-3 h-3" />
                Keep
              </Button>
            )}
            {onSelectRefine && (
              <Button
                size="icon"
                variant={isRefineTarget ? "default" : "ghost"}
                className="h-7 w-7"
                title="Refine with AI Analyst"
                onClick={() => onSelectRefine(widget)}
              >
                <Sparkles className="w-3.5 h-3.5" />
              </Button>
            )}
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              title="Export CSV"
              onClick={handleExportCsv}
            >
              <Download className="w-3.5 h-3.5" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7 text-xs"
              title="Export PNG"
              onClick={handleExportPng}
            >
              PNG
            </Button>
            {onDiscard && (
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-destructive"
                title="Discard widget"
                onClick={() => onDiscard(widget.id)}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {renderVisual()}

        {!widget.isDraft && onUpdateCadence && (
          <div className="flex items-center justify-between pt-2 border-t text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateCadence(
                    widget.id,
                    widget.refreshMode === "STATIC" ? "SCHEDULED" : "STATIC",
                    widget.refreshIntervalSec ?? 300
                  )
                }
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border hover:bg-muted transition-colors text-foreground"
              >
                {widget.refreshMode === "STATIC" ? (
                  <>
                    <Snowflake className="w-3 h-3 text-sky-500" />
                    Frozen Snapshot
                  </>
                ) : (
                  <>
                    <Radio className="w-3 h-3 text-emerald-500" />
                    Auto-Refresh
                  </>
                )}
              </button>

              {widget.refreshMode === "SCHEDULED" && (
                <select
                  aria-label="Refresh interval"
                  value={widget.refreshIntervalSec ?? 300}
                  onChange={(e) =>
                    onUpdateCadence(widget.id, "SCHEDULED", Number(e.target.value))
                  }
                  className="bg-transparent border rounded px-1.5 py-0.5 text-foreground"
                >
                  <option value={30}>Every 30s</option>
                  <option value={300}>Every 5m</option>
                  <option value={3600}>Every 1h</option>
                </select>
              )}
            </div>

            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
              title="Refresh now"
            >
              <RefreshCw className={`w-3 h-3 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
