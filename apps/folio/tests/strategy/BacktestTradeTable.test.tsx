import { describe, it, expect } from "vitest";
import { render, fireEvent } from "@testing-library/react";

import { BacktestTradeTable, type BacktestTrade } from "@/components/strategy/BacktestTradeTable";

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
            entry_snapshot: null,
            exit_snapshot: null,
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
            entry_snapshot: null,
            exit_snapshot: null,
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

describe("BacktestTradeTable — expandable rows", () => {
  const tradeWithSnapshots: BacktestTrade = {
    entry_time: "2026-04-18T00:01:00Z",
    exit_time: "2026-04-18T00:05:00Z",
    side: "long" as const,
    entry_price: "65000",
    exit_price: "65100",
    size: "0.1",
    pnl: "6.52",
    fees: "6.5",
    entry_snapshot: {
      current: {
        delta_trade: "0.5", cvd: "1823.4", delta_bar: "42",
        poc_bar: "65020", value_area_bar: ["64940", "65080"],
        stacked_imb_len_bar: 3, cvd_slope_n: "12.4", divergence: "bullish",
      },
    },
    exit_snapshot: {
      current: {
        delta_trade: "-0.2", cvd: "1810.1", delta_bar: "-18",
        poc_bar: "65010", value_area_bar: ["64900", "65040"],
        stacked_imb_len_bar: 0, cvd_slope_n: "3.1", divergence: "bearish",
      },
    },
  };

  it("starts collapsed with aria-expanded=false", () => {
    const { getAllByRole } = render(<BacktestTradeTable trades={[tradeWithSnapshots]} />);
    const toggle = getAllByRole("button")[0];
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens and reveals two snapshot articles on click", () => {
    const { getAllByRole, container } = render(<BacktestTradeTable trades={[tradeWithSnapshots]} />);
    const toggle = getAllByRole("button")[0];
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(container.querySelectorAll("article").length).toBe(2);
  });
});
