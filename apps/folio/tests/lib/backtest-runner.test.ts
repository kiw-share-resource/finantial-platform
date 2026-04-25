// apps/folio/tests/lib/backtest-runner.test.ts
import { describe, it, expect, beforeEach, vi } from "vitest";
import { runBacktestLaunch, type SweepCell } from "@/lib/backtest-runner";

const PAYLOAD = {
  symbol: "BTCUSDT",
  start: "2025-06-01T00:00:00Z",
  end: "2025-06-02T00:00:00Z",
  strategy: "divergence_v1",
  starting_capital: "10000",
};

describe("runBacktestLaunch", () => {
  beforeEach(() => { vi.restoreAllMocks(); });

  it("completes all cells when concurrency=4 and 8 cells given", async () => {
    const fetchCalls: string[] = [];
    const spy = vi.spyOn(global, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : (input as Request).url;
      fetchCalls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.endsWith("/api/strategy/backtest")) {
        return new Response(JSON.stringify({ id: `run-${fetchCalls.length}`, status: "done" }), { status: 200 });
      }
      return new Response("", { status: 200 });
    });
    const cells: SweepCell[] = Array.from({ length: 8 }, (_, i) => ({ index: i, params: { x: i } }));
    const progress: Array<[number, string]> = [];
    await runBacktestLaunch("group1", "sweep1", cells, PAYLOAD, (i, s) => progress.push([i, s]), 4);

    expect(progress.filter(([, s]) => s === "done")).toHaveLength(8);
    expect(fetchCalls.filter((c) => c.includes("POST /api/strategy/backtest"))).toHaveLength(8);
    expect(fetchCalls.filter((c) => c.includes("PATCH /api/strategy/backtest-group/group1/launch/sweep1"))).toHaveLength(9);
    spy.mockRestore();
  });

  it("marks a failed cell as 'error' but keeps other cells running", async () => {
    vi.spyOn(global, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : (input as Request).url;
      if (url.endsWith("/api/strategy/backtest")) {
        const body = JSON.parse((init?.body as string) ?? "{}");
        if (body.params?.x === 2) return new Response(JSON.stringify({ error: "boom" }), { status: 500 });
        return new Response(JSON.stringify({ id: "ok", status: "done" }), { status: 200 });
      }
      return new Response("", { status: 200 });
    });
    const cells: SweepCell[] = Array.from({ length: 4 }, (_, i) => ({ index: i, params: { x: i } }));
    const progress: Array<[number, string]> = [];
    await runBacktestLaunch("group1", "s", cells, PAYLOAD, (i, s) => progress.push([i, s]), 2);

    const byCell = new Map(progress.map(([i, s]) => [i, s]));
    expect(byCell.get(0)).toBe("done");
    expect(byCell.get(1)).toBe("done");
    expect(byCell.get(2)).toBe("error");
    expect(byCell.get(3)).toBe("done");
  });

  it("does not exceed the given concurrency", async () => {
    let inflight = 0;
    let peak = 0;
    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : (input as Request).url;
      if (url.endsWith("/api/strategy/backtest")) {
        inflight++; peak = Math.max(peak, inflight);
        await new Promise((r) => setTimeout(r, 20));
        inflight--;
        return new Response(JSON.stringify({ id: "x" }), { status: 200 });
      }
      return new Response("", { status: 200 });
    });
    const cells: SweepCell[] = Array.from({ length: 12 }, (_, i) => ({ index: i, params: { x: i } }));
    await runBacktestLaunch("group1", "s", cells, PAYLOAD, () => {}, 3);
    expect(peak).toBeLessThanOrEqual(3);
  });
});
