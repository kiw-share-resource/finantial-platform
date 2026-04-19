import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";

import { EquityChart } from "@/components/strategy/EquityChart";

vi.mock("echarts-for-react", () => ({
  default: ({ option }: { option: unknown }) => (
    <div data-testid="echart" data-option={JSON.stringify(option)} />
  ),
}));

describe("EquityChart", () => {
  it("renders echarts with a line series over the equity points", () => {
    const { getByTestId } = render(
      <EquityChart
        points={[
          { bar_time: "2026-04-18T00:00:00Z", equity: "10000" },
          { bar_time: "2026-04-18T00:01:00Z", equity: "10050" },
        ]}
      />,
    );
    const opt = JSON.parse(getByTestId("echart").getAttribute("data-option")!);
    expect(opt.series[0].type).toBe("line");
    expect(opt.series[0].data.length).toBe(2);
    expect(opt.series[0].data[0][1]).toBe(10000);
  });

  it("shows empty state for no points", () => {
    const { container } = render(<EquityChart points={[]} />);
    expect(container.textContent).toContain("—");
  });
});
