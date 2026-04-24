import { describe, it, expect } from "vitest";
import { buildSweepSuggestion, type SweepSuggestionInput } from "@/lib/build-sweep-suggestion";

function makeRun(params: Record<string, number>, sharpe: number | null) {
  return { params, sharpe };
}

describe("buildSweepSuggestion", () => {
  it("widens outward when all cells lost money and peak is at an outer edge", () => {
    const input: SweepSuggestionInput = {
      axes: { lookback: [4, 8, 16, 32] },
      runs: [
        makeRun({ lookback: 4 }, -2.1),
        makeRun({ lookback: 8 }, -1.5),
        makeRun({ lookback: 16 }, -0.9),
        makeRun({ lookback: 32 }, -0.4),
      ],
    };
    const s = buildSweepSuggestion(input);
    expect(s.kind).toBe("widen");
    expect(s.newAxes?.lookback).toEqual([64, 128]);
  });

  it("refines around an interior peak", () => {
    const input: SweepSuggestionInput = {
      axes: { lookback: [4, 8, 16, 32] },
      runs: [
        makeRun({ lookback: 4 }, 0.1),
        makeRun({ lookback: 8 }, 0.5),
        makeRun({ lookback: 16 }, 1.42),
        makeRun({ lookback: 32 }, 0.8),
      ],
    };
    const s = buildSweepSuggestion(input);
    expect(s.kind).toBe("refine_around_peak");
    expect(s.newAxes?.lookback).toEqual([8, 12, 16, 24, 32]);
  });

  it("returns no_response when sharpe is nearly constant", () => {
    const input: SweepSuggestionInput = {
      axes: { lookback: [4, 8, 16] },
      runs: [
        makeRun({ lookback: 4 }, 0.3),
        makeRun({ lookback: 8 }, 0.31),
        makeRun({ lookback: 16 }, 0.29),
      ],
    };
    const s = buildSweepSuggestion(input);
    expect(s.kind).toBe("no_response");
    expect(s.newAxes).toBeNull();
  });

  it("returns no_suggestion on a profitable mixed-interior sweep", () => {
    const input: SweepSuggestionInput = {
      axes: { lookback: [4, 8] },
      runs: [makeRun({ lookback: 4 }, 0.5), makeRun({ lookback: 8 }, 1.0)],
    };
    const s = buildSweepSuggestion(input);
    expect(s.kind).toBe("no_suggestion");
  });

  it("ignores runs with null sharpe", () => {
    const input: SweepSuggestionInput = {
      axes: { lookback: [4, 8] },
      runs: [makeRun({ lookback: 4 }, null), makeRun({ lookback: 8 }, null)],
    };
    const s = buildSweepSuggestion(input);
    expect(s.kind).toBe("no_suggestion");
  });
});
