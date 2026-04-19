/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";

import { DocsSidebar } from "@/components/strategy/DocsSidebar";

vi.mock("next/navigation", () => ({
  usePathname: () => "/strategy/order-flow/docs/release-plan",
}));

describe("DocsSidebar", () => {
  it("renders 3 sub-section links", () => {
    const { getByText } = render(<DocsSidebar strategyId="order-flow" />);
    expect(getByText("Reference")).toBeTruthy();
    expect(getByText("Release plan")).toBeTruthy();
    expect(getByText("Versions")).toBeTruthy();
  });

  it("marks the current sub-section with aria-current", () => {
    const { getByRole } = render(<DocsSidebar strategyId="order-flow" />);
    const link = getByRole("link", { name: "Release plan" });
    expect(link.getAttribute("aria-current")).toBe("page");
  });

  it("renders a nav landmark with an aria-label", () => {
    const { getByRole } = render(<DocsSidebar strategyId="order-flow" />);
    expect(getByRole("navigation", { name: /documentation/i })).toBeTruthy();
  });
});
