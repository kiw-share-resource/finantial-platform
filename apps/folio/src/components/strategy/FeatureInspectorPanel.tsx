"use client";

import { FeatureCard } from "@/components/strategy/FeatureCard";
import { type FeatureKey } from "@/components/strategy/featureExplanations";
import type { FeatureSnapshot } from "@/components/strategy/types";

const FEATURE_ORDER: FeatureKey[] = [
  "cvd",
  "cvd_slope_n",
  "delta_bar",
  "delta_trade",
  "poc_bar",
  "value_area_bar",
  "stacked_imb_len_bar",
  "divergence",
];

export interface FeatureInspectorPanelProps {
  snapshot: FeatureSnapshot | null;
  replay?: boolean;
}

function displayValue(
  snap: FeatureSnapshot | null,
  key: FeatureKey,
  replay: boolean,
): string {
  if (replay || !snap) return "—";
  const c = snap.current;
  switch (key) {
    case "delta_trade":
      return c.delta_trade;
    case "cvd":
      return c.cvd;
    case "delta_bar":
      return c.delta_bar;
    case "poc_bar":
      return c.poc_bar ?? "—";
    case "value_area_bar":
      return c.value_area_bar
        ? `${c.value_area_bar[0]} – ${c.value_area_bar[1]}`
        : "—";
    case "stacked_imb_len_bar":
      return String(c.stacked_imb_len_bar);
    case "cvd_slope_n":
      return c.cvd_slope_n;
    case "divergence":
      return c.divergence;
  }
}

function historyFor(snap: FeatureSnapshot | null, key: FeatureKey): string[] {
  if (!snap) return [];
  return snap.history[key] ?? [];
}

export function FeatureInspectorPanel({
  snapshot,
  replay = false,
}: FeatureInspectorPanelProps) {
  return (
    <aside
      aria-label="Feature inspector"
      style={{
        width: 320,
        flexShrink: 0,
        background: "var(--card)",
        borderLeft: "1px solid var(--border)",
        padding: 16,
        overflow: "auto",
      }}
    >
      <header style={{ marginBottom: 14 }}>
        <div
          style={{
            fontSize: 10,
            textTransform: "uppercase",
            letterSpacing: "0.12em",
            color: "var(--text-muted)",
            fontWeight: 500,
          }}
        >
          Live features
        </div>
        <h2
          style={{
            fontSize: 18,
            fontWeight: 400,
            letterSpacing: "-0.01em",
            margin: "4px 0 0",
            color: "var(--text)",
          }}
        >
          Feature inspector
        </h2>
      </header>
      {FEATURE_ORDER.map((key) => (
        <FeatureCard
          key={key}
          featureKey={key}
          displayValue={displayValue(snapshot, key, replay)}
          history={historyFor(snapshot, key)}
          replay={replay}
        />
      ))}
    </aside>
  );
}
