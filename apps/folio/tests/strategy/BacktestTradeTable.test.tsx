import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";

import { BacktestTradeTable } from "@/components/strategy/BacktestTradeTable";

describe("BacktestTradeTable", () => {
  it("renders one row per trade", () => {
    const { container } = render(
      <BacktestTradeTable
        trades={[
          {
            entry_time: "2026-04-18T00:01:00Z",
            exit_time: "2026-04-18T00:05:00Z",
            side: "long",
            entry_price: "65000",
            exit_price: "65100",
            size: "0.1",
            pnl: "6.52",
            fees: "6.5",
          },
          {
            entry_time: "2026-04-18T00:10:00Z",
            exit_time: "2026-04-18T00:12:00Z",
            side: "short",
            entry_price: "65200",
            exit_price: "65100",
            size: "0.1",
            pnl: "3.48",
            fees: "6.5",
          },
        ]}
      />,
    );
    const rows = container.querySelectorAll("tbody tr");
    expect(rows.length).toBe(2);
  });

  it("shows empty state when no trades", () => {
    const { container } = render(<BacktestTradeTable trades={[]} />);
    expect(container.textContent).toContain("No trades");
  });
});
