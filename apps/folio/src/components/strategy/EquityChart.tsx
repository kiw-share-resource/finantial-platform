"use client";

import ReactECharts from "echarts-for-react";

export interface EquityPoint {
  bar_time: string;
  equity: string;
}

export interface EquityChartProps {
  points: EquityPoint[];
  height?: number;
}

export function EquityChart({ points, height = 280 }: EquityChartProps) {
  if (points.length === 0) {
    return (
      <div
        style={{
          height,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "var(--text-muted)",
          fontSize: 14,
        }}
      >
        —
      </div>
    );
  }

  const data = points.map((p) => [Date.parse(p.bar_time), parseFloat(p.equity)]);
  const option = {
    grid: { left: 50, right: 20, top: 20, bottom: 30 },
    xAxis: { type: "time" },
    yAxis: { type: "value", scale: true },
    tooltip: { trigger: "axis" },
    series: [
      {
        type: "line",
        data,
        showSymbol: false,
        smooth: false,
        lineStyle: { color: "var(--positive)", width: 1.5 },
        areaStyle: { color: "var(--positive)", opacity: 0.08 },
      },
    ],
  };
  return <ReactECharts option={option} style={{ height }} />;
}
