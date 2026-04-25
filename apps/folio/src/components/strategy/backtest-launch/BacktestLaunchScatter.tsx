"use client";

import ReactECharts from "echarts-for-react";
import { useState } from "react";

export interface BacktestLaunchScatterRun {
  params: Record<string, number>;
  sharpe: number | null;
  final_equity: string | null;
  profit_factor: number | null;
  trade_count: number | null;
}

export interface BacktestLaunchScatterProps {
  axisNames: string[];
  runs: BacktestLaunchScatterRun[];
}

const METRICS = ["sharpe", "final_equity", "profit_factor", "trade_count"] as const;
type Metric = typeof METRICS[number];

function extractMetric(r: BacktestLaunchScatterRun, m: Metric): number | null {
  if (m === "sharpe") return r.sharpe;
  if (m === "final_equity") return r.final_equity ? parseFloat(r.final_equity) : null;
  if (m === "profit_factor") return r.profit_factor;
  if (m === "trade_count") return r.trade_count;
  return null;
}

export function BacktestLaunchScatter({ axisNames, runs }: BacktestLaunchScatterProps) {
  const [xAxis, setXAxis] = useState<string>(axisNames[0] ?? "");
  const [yMetric, setYMetric] = useState<Metric>("sharpe");
  const [color, setColor] = useState<string>("(none)");

  const selectStyle = { padding: "4px 8px", border: "1px solid var(--border)", borderRadius: 4, background: "var(--card)", color: "var(--text)", fontSize: 12, marginLeft: 6 };

  const hasColor = color !== "(none)";
  const colorVals = hasColor ? Array.from(new Set(runs.map((r) => r.params[color]))).sort((a, b) => a - b) : [];
  const palette = ["#7A9B76", "#C4A55A", "#8A7F76", "#C4786A", "#5A8A8A", "#9B6B8F", "#6B8FC4", "#C4B0786A"];

  const series = hasColor
    ? colorVals.map((cv, i) => ({
        type: "scatter" as const,
        name: `${color}=${cv}`,
        data: runs.filter((r) => r.params[color] === cv).map((r) => [r.params[xAxis], extractMetric(r, yMetric)]).filter((p) => p[1] != null),
        itemStyle: { color: palette[i % palette.length] },
        symbolSize: 10,
      }))
    : [{ type: "scatter" as const, name: yMetric, data: runs.map((r) => [r.params[xAxis], extractMetric(r, yMetric)]).filter((p) => p[1] != null), itemStyle: { color: "var(--text)" }, symbolSize: 10 }];

  const option = {
    tooltip: { trigger: "item", formatter: (p: { seriesName: string; value: [number, number] }) => `${xAxis}=${p.value[0]}<br/>${yMetric}=${p.value[1]?.toFixed(3) ?? "—"}${hasColor ? `<br/>${p.seriesName}` : ""}` },
    legend: hasColor ? { top: 0 } : undefined,
    grid: { left: 60, right: 20, top: hasColor ? 40 : 20, bottom: 50 },
    xAxis: { type: "value", name: xAxis, nameLocation: "middle", nameGap: 26, scale: true },
    yAxis: { type: "value", name: yMetric, nameLocation: "middle", nameGap: 40, scale: true },
    series,
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 10, fontSize: 12, color: "var(--text-muted)" }}>
        <label>X<select style={selectStyle} value={xAxis} onChange={(e) => setXAxis(e.target.value)}>{axisNames.map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        <label style={{ marginLeft: 12 }}>Y<select style={selectStyle} value={yMetric} onChange={(e) => setYMetric(e.target.value as Metric)}>{METRICS.map((m) => <option key={m} value={m}>{m}</option>)}</select></label>
        <label style={{ marginLeft: 12 }}>color<select style={selectStyle} value={color} onChange={(e) => setColor(e.target.value)}>
          <option>(none)</option>
          {axisNames.filter((n) => n !== xAxis).map((n) => <option key={n} value={n}>{n}</option>)}
        </select></label>
      </div>
      <div className="card" style={{ padding: 16 }}>
        <ReactECharts option={option} style={{ height: 360 }} />
      </div>
    </div>
  );
}
