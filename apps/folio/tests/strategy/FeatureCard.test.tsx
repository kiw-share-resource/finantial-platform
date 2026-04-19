/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect } from "vitest";
import { render, fireEvent } from "@testing-library/react";

import { FeatureCard } from "@/components/strategy/FeatureCard";

describe("FeatureCard", () => {
  it("renders name and current value", () => {
    const { container } = render(
      <FeatureCard featureKey="cvd" displayValue="1,823.4" history={["1780", "1801", "1823"]} />,
    );
    expect(container.textContent).toContain("CVD");
    expect(container.textContent).toContain("1,823.4");
  });

  it("renders a sparkline when history has ≥ 2 points", () => {
    const { container } = render(
      <FeatureCard featureKey="cvd" displayValue="1823" history={["1780", "1801", "1823"]} />,
    );
    expect(container.querySelector("svg polyline")).toBeTruthy();
  });

  it("expands explanation on click", () => {
    const { getByRole, container } = render(
      <FeatureCard featureKey="cvd" displayValue="1823" history={["1780", "1823"]} />,
    );
    const toggle = getByRole("button", { name: /what is this/i });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(container.textContent).toContain("cumulative volume delta");
  });

  it("shows em-dash in replay mode", () => {
    const { container } = render(
      <FeatureCard featureKey="cvd" displayValue="—" history={[]} replay />,
    );
    expect(container.textContent).toContain("—");
    expect(container.querySelector("svg polyline")).toBeFalsy();
  });
});
