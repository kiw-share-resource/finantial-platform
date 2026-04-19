/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, beforeEach } from "vitest";
import { render, fireEvent } from "@testing-library/react";

import { FeatureInspectorDrawer } from "@/components/strategy/FeatureInspectorDrawer";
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
    cvd_slope_n: ["10", "11", "12"],
    stacked_imb_len_bar: ["1", "2", "3"],
  },
});

beforeEach(() => {
  localStorage.clear();
});

describe("FeatureInspectorDrawer", () => {
  it("starts closed by default", () => {
    const { queryByText } = render(<FeatureInspectorDrawer snapshot={mkSnap()} />);
    expect(queryByText(/Feature inspector/i)).toBeFalsy();
  });

  it("opens when the tab is clicked", () => {
    const { getByRole, queryByText } = render(
      <FeatureInspectorDrawer snapshot={mkSnap()} />,
    );
    fireEvent.click(getByRole("button", { name: /open feature inspector/i }));
    expect(queryByText(/Feature inspector/i)).toBeTruthy();
  });

  it("renders 8 feature cards when open", () => {
    const { getByRole, container } = render(
      <FeatureInspectorDrawer snapshot={mkSnap()} />,
    );
    fireEvent.click(getByRole("button", { name: /open feature inspector/i }));
    expect(container.querySelectorAll("article").length).toBe(8);
  });

  it("persists open state to localStorage", () => {
    const { getByRole } = render(<FeatureInspectorDrawer snapshot={mkSnap()} />);
    fireEvent.click(getByRole("button", { name: /open feature inspector/i }));
    expect(localStorage.getItem("strategy.featureDrawer.open")).toBe("true");
  });

  it("renders em-dash cards when snapshot is null (replay)", () => {
    const { getByRole, container } = render(
      <FeatureInspectorDrawer snapshot={null} replay />,
    );
    fireEvent.click(getByRole("button", { name: /open feature inspector/i }));
    const articles = container.querySelectorAll("article");
    expect(articles.length).toBe(8);
    articles.forEach((a) => expect(a.textContent).toContain("—"));
  });
});
