/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";

import { FeatureInspectorPanel } from "@/components/strategy/FeatureInspectorPanel";
import type { FeatureSnapshot } from "@/components/strategy/types";

const mkSnap = (): FeatureSnapshot => ({
  current: {
    delta_trade: "0.5",
    cvd: "1823.4",
    delta_bar: "42",
    poc_bar: "65020",
    value_area_bar: ["64940", "65080"],
    stacked_imb_len_bar: 3,
    cvd_slope_n: "12.4",
    divergence: "none",
  },
  history: {
    cvd: ["1780", "1801", "1823"],
    delta_bar: ["-10", "20", "42"],
  },
});

describe("FeatureInspectorPanel", () => {
  it("renders 8 feature cards", () => {
    const { container } = render(<FeatureInspectorPanel snapshot={mkSnap()} />);
    expect(container.querySelectorAll("article").length).toBe(8);
  });

  it("renders em-dash cards when snapshot is null (replay)", () => {
    const { container } = render(<FeatureInspectorPanel snapshot={null} replay />);
    const articles = container.querySelectorAll("article");
    expect(articles.length).toBe(8);
    articles.forEach((a) => expect(a.textContent).toContain("—"));
  });
});
