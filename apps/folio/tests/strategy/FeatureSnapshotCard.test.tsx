/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";

import { FeatureSnapshotCard } from "@/components/strategy/FeatureSnapshotCard";

const snap = {
  current: {
    delta_trade: "0.5",
    cvd: "1823.4",
    delta_bar: "42",
    poc_bar: "65020",
    value_area_bar: ["64940", "65080"],
    stacked_imb_len_bar: 3,
    cvd_slope_n: "12.4",
    divergence: "bullish",
  },
};

describe("FeatureSnapshotCard", () => {
  it("renders all 8 feature values when snapshot is present", () => {
    const { container } = render(
      <FeatureSnapshotCard kind="entry" timestamp="2026-04-14T00:05:00Z" snapshot={snap as any} side="long" />,
    );
    const text = container.textContent ?? "";
    expect(text).toContain("1823.4");
    expect(text).toContain("42");
    expect(text).toContain("65020");
    expect(text).toContain("64940");
    expect(text).toContain("65080");
    expect(text).toContain("3");
    expect(text).toContain("12.4");
    expect(text).toContain("bullish");
  });

  it("shows em-dash when snapshot is null", () => {
    const { container } = render(
      <FeatureSnapshotCard kind="entry" timestamp="2026-04-14T00:05:00Z" snapshot={null} side="long" />,
    );
    expect(container.textContent).toContain("—");
  });

  it("entry card labels the entry reason from the divergence value", () => {
    const { container } = render(
      <FeatureSnapshotCard kind="entry" timestamp="2026-04-14T00:05:00Z" snapshot={snap as any} side="long" />,
    );
    expect(container.textContent).toContain("bullish");
  });

  it("exit card labels exit reason as 'opposite divergence' when snapshot divergence opposes the position side", () => {
    const oppositeSnap = { current: { ...snap.current, divergence: "bearish" } };
    const { container } = render(
      <FeatureSnapshotCard kind="exit" timestamp="2026-04-14T00:20:00Z" snapshot={oppositeSnap as any} side="long" />,
    );
    expect(container.textContent?.toLowerCase()).toContain("opposite divergence");
  });

  it("exit card labels exit reason as 'time stop' when snapshot divergence is 'none'", () => {
    const neutralSnap = { current: { ...snap.current, divergence: "none" } };
    const { container } = render(
      <FeatureSnapshotCard kind="exit" timestamp="2026-04-14T00:20:00Z" snapshot={neutralSnap as any} side="long" />,
    );
    expect(container.textContent?.toLowerCase()).toContain("time stop");
  });
});
