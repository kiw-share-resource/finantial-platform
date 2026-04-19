import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";

import { BacktestStats } from "@/components/strategy/BacktestStats";

describe("BacktestStats", () => {
  it("renders six stat cards", () => {
    const { container, getByText } = render(
      <BacktestStats
        stats={{
          final_equity: "10123.45",
          sharpe: 1.8,
          max_drawdown_pct: 0.05,
          win_rate: 0.52,
          profit_factor: 2.1,
          trade_count: 17,
        }}
      />,
    );
    expect(container.querySelectorAll("article").length).toBe(6);
    expect(getByText(/final equity/i)).toBeTruthy();
    expect(getByText(/sharpe/i)).toBeTruthy();
  });

  it("shows em-dash when stats are null", () => {
    const { container } = render(<BacktestStats stats={null} />);
    const articles = container.querySelectorAll("article");
    expect(articles.length).toBe(6);
    articles.forEach((a) => expect(a.textContent).toContain("—"));
  });
});
