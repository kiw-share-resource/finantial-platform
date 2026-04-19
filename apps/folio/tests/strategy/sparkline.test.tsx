/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";

import { Sparkline } from "@/components/strategy/sparkline";

describe("Sparkline", () => {
  it("renders a dash for empty input", () => {
    const { container } = render(<Sparkline values={[]} width={100} height={40} />);
    expect(container.textContent).toContain("—");
  });

  it("renders a dash for single-point input", () => {
    const { container } = render(<Sparkline values={["1.5"]} width={100} height={40} />);
    expect(container.textContent).toContain("—");
  });

  it("renders an svg polyline for ≥2 points", () => {
    const { container } = render(<Sparkline values={["1", "2", "3"]} width={100} height={40} />);
    expect(container.querySelector("svg")).toBeTruthy();
    expect(container.querySelector("polyline")).toBeTruthy();
  });

  it("uses sage when rising (last > first)", () => {
    const { container } = render(<Sparkline values={["1", "2", "3"]} width={100} height={40} />);
    const stroke = container.querySelector("polyline")!.getAttribute("stroke");
    expect(stroke).toBe("var(--positive)");
  });

  it("uses terracotta when falling (last < first)", () => {
    const { container } = render(<Sparkline values={["3", "2", "1"]} width={100} height={40} />);
    const stroke = container.querySelector("polyline")!.getAttribute("stroke");
    expect(stroke).toBe("var(--negative)");
  });
});
