// apps/folio/src/lib/backtest-runner.ts
export type CellStatus = "pending" | "running" | "done" | "error";

export interface SweepCell {
  index: number;
  params: Record<string, number>;
}

export interface SweepPayload {
  symbol: string;
  start: string;
  end: string;
  strategy: string;
  starting_capital: string;
}

export type OnProgress = (index: number, status: CellStatus, runId?: string) => void;

async function patchProgress(
  groupId: string,
  body: { status?: string; completedCount?: number; completedAt?: string | null },
): Promise<void> {
  await fetch(`/api/strategy/backtest-group/${groupId}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function runCell(
  groupId: string,
  cell: SweepCell,
  payload: SweepPayload,
  onProgress: OnProgress,
): Promise<"done" | "error"> {
  onProgress(cell.index, "running");
  try {
    const r = await fetch("/api/strategy/backtest", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...payload, params: cell.params, groupId }),
    });
    if (!r.ok) {
      onProgress(cell.index, "error");
      return "error";
    }
    const body = (await r.json()) as { id?: string };
    onProgress(cell.index, "done", body.id);
    return "done";
  } catch {
    onProgress(cell.index, "error");
    return "error";
  }
}

export async function runBacktestGroup(
  groupId: string,
  cells: SweepCell[],
  payload: SweepPayload,
  onProgress: OnProgress,
  concurrency = 4,
): Promise<{ done: number; error: number }> {
  let completed = 0;
  let errored = 0;
  const queue = [...cells];

  async function worker() {
    while (queue.length > 0) {
      const cell = queue.shift();
      if (!cell) break;
      const result = await runCell(groupId, cell, payload, onProgress);
      if (result === "done") {
        completed++;
        await patchProgress(groupId, { completedCount: completed });
      } else {
        errored++;
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, cells.length) }, () => worker()));

  const finalStatus = completed === 0 && errored > 0 ? "error" : "done";
  await patchProgress(groupId, { status: finalStatus, completedAt: new Date().toISOString() });

  return { done: completed, error: errored };
}
