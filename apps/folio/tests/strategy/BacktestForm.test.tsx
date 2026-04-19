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
    });
  });

  it("disables submit while pending", () => {
    const { getByRole } = render(<BacktestForm onSubmit={() => {}} pending />);
    expect((getByRole("button", { name: /run backtest/i }) as HTMLButtonElement).disabled).toBe(true);
  });
});
