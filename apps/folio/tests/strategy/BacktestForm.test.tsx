/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi } from "vitest";
import { render, fireEvent } from "@testing-library/react";

import { BacktestForm } from "@/components/strategy/BacktestForm";

describe("BacktestForm", () => {
  it("calls onSubmit with form values", () => {
    const onSubmit = vi.fn();
    const { getByLabelText, getByRole } = render(<BacktestForm onSubmit={onSubmit} />);
    fireEvent.change(getByLabelText(/symbol/i), { target: { value: "BTCUSDT" } });
    fireEvent.change(getByLabelText(/^start$/i), { target: { value: "2026-04-18T00:00" } });
    fireEvent.change(getByLabelText(/end/i), { target: { value: "2026-04-18T23:59" } });
    fireEvent.change(getByLabelText(/starting capital/i), { target: { value: "10000" } });
    fireEvent.click(getByRole("button", { name: /run backtest/i }));
    expect(onSubmit).toHaveBeenCalledWith({
      symbol: "BTCUSDT",
      start: "2026-04-18T00:00",
      end: "2026-04-18T23:59",
      strategy: "divergence_v1",
      starting_capital: "10000",
      params: {
        max_holding_bars: 30,
        slope_n: 20,
        divergence_lookback: 8,
        stacked_min_ratio: "3",
        value_area_coverage: "0.70",
      },
    });
  });

  it("disables submit while pending", () => {
    const { getByRole } = render(<BacktestForm onSubmit={() => {}} pending />);
    expect((getByRole("button", { name: /run backtest/i }) as HTMLButtonElement).disabled).toBe(true);
  });
});

import { fireEvent as fe } from "@testing-library/react";

describe("BacktestForm — Advanced params", () => {
  it("collapses advanced section by default", () => {
    const { container } = render(<BacktestForm onSubmit={() => {}} />);
    expect(container.querySelector("details")?.open).toBe(false);
  });

  it("submits params with defaults when advanced is never opened", () => {
    const onSubmit = vi.fn();
    const { getByLabelText, getByRole } = render(<BacktestForm onSubmit={onSubmit} />);
    fe.change(getByLabelText(/symbol/i), { target: { value: "BTCUSDT" } });
    fe.change(getByLabelText(/^start$/i), { target: { value: "2026-04-18T00:00" } });
    fe.change(getByLabelText(/^end$/i), { target: { value: "2026-04-18T23:59" } });
    fe.change(getByLabelText(/starting capital/i), { target: { value: "10000" } });
    fe.click(getByRole("button", { name: /run backtest/i }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        params: {
          max_holding_bars: 30,
          slope_n: 20,
          divergence_lookback: 8,
          stacked_min_ratio: "3",
          value_area_coverage: "0.70",
        },
      }),
    );
  });

  it("reset button restores defaults in the advanced inputs", () => {
    const onSubmit = vi.fn();
    const { getByLabelText, getByRole } = render(<BacktestForm onSubmit={onSubmit} />);
    const maxHold = getByLabelText(/max holding bars/i);
    fe.change(maxHold, { target: { value: "5" } });
    expect((maxHold as HTMLInputElement).value).toBe("5");
    fe.click(getByRole("button", { name: /reset/i }));
    expect((maxHold as HTMLInputElement).value).toBe("30");
  });
});
