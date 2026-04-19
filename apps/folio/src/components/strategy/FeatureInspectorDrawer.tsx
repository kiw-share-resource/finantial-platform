"use client";

import { useEffect, useState } from "react";

import { FeatureCard } from "@/components/strategy/FeatureCard";
import { type FeatureKey } from "@/components/strategy/featureExplanations";
import type { FeatureSnapshot } from "@/components/strategy/types";

const STORAGE_KEY = "strategy.featureDrawer.open";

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

export interface FeatureInspectorDrawerProps {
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

export function FeatureInspectorDrawer({
  snapshot,
  replay = false,
}: FeatureInspectorDrawerProps) {
  const [open, setOpen] = useState<boolean>(false);

  useEffect(() => {
    setOpen(localStorage.getItem(STORAGE_KEY) === "true");
  }, []);

  const toggle = () => {
    setOpen((o) => {
      const next = !o;
      localStorage.setItem(STORAGE_KEY, String(next));
      return next;
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={toggle}
        aria-label={open ? "Close feature inspector" : "Open feature inspector"}
        style={{
          position: "fixed",
          right: open ? 360 : 0,
          top: 140,
          width: 36,
          height: 132,
          borderRadius: "6px 0 0 6px",
          border: "1px solid var(--positive)",
          borderRight: "none",
          background: "var(--positive)",
          color: "var(--card)",
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          cursor: "pointer",
          zIndex: 10,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
        }}
      >
        <span
          style={{
            writingMode: "vertical-rl",
            transform: "rotate(180deg)",
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          {open ? "›  Close" : "‹  Features"}
        </span>
      </button>
      {open && (
        <aside
          style={{
            position: "fixed",
            right: 0,
            top: 80,
            bottom: 0,
            width: 360,
            background: "var(--card)",
            borderLeft: "1px solid var(--border)",
            overflow: "auto",
            padding: 16,
            zIndex: 9,
          }}
          aria-label="Feature inspector"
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
      )}
    </>
  );
}
