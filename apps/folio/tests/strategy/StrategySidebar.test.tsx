/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";

import { StrategySidebar } from "@/components/strategy/StrategySidebar";

vi.mock("next/navigation", () => ({
  usePathname: () => "/strategy/order-flow/chart/BTCUSDT",
}));

describe("StrategySidebar", () => {
  it("renders the back link and 4 section links", () => {
    const { getByRole, getByText } = render(
      <StrategySidebar strategyId="order-flow" strategyName="Order Flow" />,
    );
    expect(getByRole("link", { name: /back to strategies/i })).toBeTruthy();
    expect(getByText("Chart & features")).toBeTruthy();
    expect(getByText("Documentation")).toBeTruthy();
    expect(getByText("Backtest")).toBeTruthy();
    expect(getByText("Live trading")).toBeTruthy();
  });

  it("marks the Chart & features link as current on a /chart path", () => {
    const { getByRole } = render(
      <StrategySidebar strategyId="order-flow" strategyName="Order Flow" />,
    );
    const link = getByRole("link", { name: /chart & features/i });
    expect(link.getAttribute("aria-current")).toBe("page");
  });

  it("renders a 'soon' pill on Live trading", () => {
    const { container } = render(
      <StrategySidebar strategyId="order-flow" strategyName="Order Flow" />,
    );
    expect(container.textContent).toContain("soon");
  });

  it("renders a nav landmark with an aria-label", () => {
    const { getByRole } = render(
      <StrategySidebar strategyId="order-flow" strategyName="Order Flow" />,
    );
    const nav = getByRole("navigation", { name: /strategy sections/i });
    expect(nav).toBeTruthy();
  });
});
