"use client";

import type { SweepSuggestion } from "@/lib/build-sweep-suggestion";

export interface BacktestLaunchRefineCardProps {
  suggestion: SweepSuggestion;
  onRefine: (newAxes: Record<string, number[]>, rationale: string) => void;
  pending?: boolean;
}

export function BacktestLaunchRefineCard({ suggestion, onRefine, pending = false }: BacktestLaunchRefineCardProps) {
  const canRefine = suggestion.kind !== "no_suggestion" && suggestion.kind !== "no_response" && suggestion.newAxes !== null;

  return (
    <div className="card" style={{ background: "var(--warning-bg)", border: "1px solid var(--warning)", borderRadius: 12, padding: "18px 20px" }}>
      <div className="label" style={{ color: "var(--warning)", marginBottom: 8 }}>Refine · auto-derived</div>
      <div style={{ fontSize: 14, lineHeight: 1.6, marginBottom: 10 }}>
        <b>{suggestion.kind}</b> — {suggestion.rationale}
      </div>
      {canRefine && (
        <>
          <div style={{ fontSize: 12, color: "var(--text-subtle)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", marginBottom: 12 }}>
            Proposed axes:
            <pre style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{JSON.stringify(suggestion.newAxes, null, 2)}</pre>
          </div>
          <button
            onClick={() => onRefine(suggestion.newAxes!, suggestion.rationale)}
            disabled={pending}
            className="pill"
            style={{ background: pending ? "var(--section-bg)" : "var(--text)", color: pending ? "var(--text-muted)" : "var(--bg)", border: "1px solid var(--border)", cursor: pending ? "default" : "pointer" }}
          >
            {pending ? "Refining…" : "Launch refinement"}
          </button>
        </>
      )}
    </div>
  );
}
