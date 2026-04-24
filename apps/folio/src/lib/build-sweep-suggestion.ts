// apps/folio/src/lib/build-sweep-suggestion.ts
export type SweepSuggestionKind = "widen" | "refine_around_peak" | "no_response" | "no_suggestion";

export interface SweepSuggestionInput {
  axes: Record<string, number[]>;
  runs: Array<{ params: Record<string, number>; sharpe: number | null }>;
}

export interface SweepSuggestion {
  kind: SweepSuggestionKind;
  newAxes: Record<string, number[]> | null;
  rationale: string;
}

function round(n: number): number {
  return Math.round(n);
}

export function buildSweepSuggestion(input: SweepSuggestionInput): SweepSuggestion {
  const done = input.runs.filter((r) => typeof r.sharpe === "number");
  if (done.length === 0) {
    return { kind: "no_suggestion", newAxes: null, rationale: "No completed runs to analyze." };
  }

  const sharpes = done.map((r) => r.sharpe as number);
  const maxS = Math.max(...sharpes);
  const minS = Math.min(...sharpes);
  const range = maxS - minS;
  const mean = sharpes.reduce((a, x) => a + x, 0) / sharpes.length;
  const stddev = Math.sqrt(sharpes.reduce((acc, v) => acc + (v - mean) ** 2, 0) / sharpes.length);

  if (range < 0.05 || stddev < 0.05 * range) {
    return {
      kind: "no_response",
      newAxes: null,
      rationale: `Sharpe spread across the grid is only ${range.toFixed(3)} — these params don't meaningfully change outcomes. Try a different param or window.`,
    };
  }

  const peak = done.find((r) => r.sharpe === maxS)!;
  const axisNames = Object.keys(input.axes);
  const peakAtMax: Record<string, boolean> = {};
  const peakAtMin: Record<string, boolean> = {};
  for (const name of axisNames) {
    const values = input.axes[name];
    const max = Math.max(...values);
    const min = Math.min(...values);
    peakAtMax[name] = peak.params[name] === max;
    peakAtMin[name] = peak.params[name] === min;
  }
  const onBoundary = axisNames.some((n) => peakAtMax[n] || peakAtMin[n]);

  if (maxS < 0 && onBoundary) {
    const newAxes: Record<string, number[]> = {};
    for (const name of axisNames) {
      const values = input.axes[name];
      const max = Math.max(...values);
      const min = Math.min(...values);
      if (peakAtMax[name]) newAxes[name] = [round(max * 2), round(max * 4)];
      else if (peakAtMin[name]) newAxes[name] = [Math.max(1, round(min / 2)), Math.max(1, round(min / 4))];
      else newAxes[name] = [peak.params[name]];
      newAxes[name] = newAxes[name].filter((v) => !values.includes(v));
    }
    return {
      kind: "widen",
      newAxes,
      rationale: "All cells lost money; best cell is at an outer edge. Extending outward from the peak.",
    };
  }

  if (!onBoundary) {
    const newAxes: Record<string, number[]> = {};
    for (const name of axisNames) {
      const sorted = [...input.axes[name]].sort((a, b) => a - b);
      const v = peak.params[name];
      const idx = sorted.indexOf(v);
      const prev = sorted[idx - 1];
      const next = sorted[idx + 1];
      const midL = round((prev + v) / 2);
      const midR = round((v + next) / 2);
      newAxes[name] = [prev, midL, v, midR, next].filter((x, i, arr) => arr.indexOf(x) === i);
    }
    return {
      kind: "refine_around_peak",
      newAxes,
      rationale: `Peak at ${JSON.stringify(peak.params)}; refining with finer neighbors around it.`,
    };
  }

  return {
    kind: "no_suggestion",
    newAxes: null,
    rationale: "Sweep is useful as-is; consider trying different symbol/window or other params.",
  };
}
