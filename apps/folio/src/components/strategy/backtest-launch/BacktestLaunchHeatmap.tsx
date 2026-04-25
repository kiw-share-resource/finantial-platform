"use client";

import ReactECharts from "echarts-for-react";
import { useState } from "react";

export interface BacktestLaunchHeatmapRun {
  params: Record<string, number>;
  sharpe: number | null;
  final_equity: string | null;
  profit_factor: number | null;
}

export interface BacktestLaunchHeatmapProps {
  axes: Record<string, number[]>;
  runs: BacktestLaunchHeatmapRun[];
}

type Metric = "sharpe" | "final_equity" | "profit_factor";

function extract(r: BacktestLaunchHeatmapRun, m: Metric): number | null {
  if (m === "sharpe") return r.sharpe;
  if (m === "final_equity") return r.final_equity ? parseFloat(r.final_equity) : null;
  if (m === "profit_factor") return r.profit_factor;
  return null;
}

export function BacktestLaunchHeatmap({ axes, runs }: BacktestLaunchHeatmapProps) {
  const [metric, setMetric] = useState<Metric>("sharpe");
  const axisNames = Object.keys(axes);
  if (axisNames.length !== 2) {
    return <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Heatmap requires exactly 2 swept axes. This sweep has {axisNames.length}.</p>;
  }
  const [xName, yName] = axisNames;
  const xs = axes[xName];
  const ys = axes[yName];
  const data: Array<[number, number, number]> = [];
  let minV = Infinity, maxV = -Infinity;
  for (const r of runs) {
    const v = extract(r, metric);
    if (v == null) continue;
    const xi = xs.indexOf(r.params[xName]);
    const yi = ys.indexOf(r.params[yName]);
    if (xi < 0 || yi < 0) continue;
    data.push([xi, yi, v]);
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }

  const option = {
    tooltip: { position: "top", formatter: (p: { data: [number, number, number] }) => `${xName}=${xs[p.data[0]]}<br/>${yName}=${ys[p.data[1]]}<br/>${metric}: ${p.data[2].toFixed(3)}` },
    grid: { left: 80, right: 20, top: 20, bottom: 50 },
    xAxis: { type: "category", data: xs.map(String), name: xName, nameLocation: "middle", nameGap: 26 },
    yAxis: { type: "category", data: ys.map(String), name: yName, nameLocation: "middle", nameGap: 56 },
    visualMap: { min: minV === Infinity ? 0 : minV, max: maxV === -Infinity ? 1 : maxV, calculable: true, orient: "horizontal", left: "center", bottom: 8, inRange: { color: ["#C4786A", "#EDE8E3", "#7A9B76"] } },
    series: [{ type: "heatmap", data, label: { show: true, formatter: (p: { data: [number, number, number] }) => p.data[2].toFixed(2) } }],
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 10 }}>
        <select value={metric} onChange={(e) => setMetric(e.target.value as Metric)} style={{ padding: "4px 8px", border: "1px solid var(--border)", borderRadius: 4, background: "var(--card)", color: "var(--text)", fontSize: 12 }}>
          <option value="sharpe">sharpe</option>
          <option value="final_equity">final $</option>
          <option value="profit_factor">profit factor</option>
        </select>
      </div>
      <div className="card" style={{ padding: 16 }}>
        <ReactECharts option={option} style={{ height: 360 }} />
      </div>
    </div>
  );
}
