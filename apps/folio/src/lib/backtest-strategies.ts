export interface BacktestableParam {
  key: string;
  label: string;
  defaultValues: number[];
  min?: number;
  max?: number;
  description?: string;
}

export const BACKTEST_STRATEGIES: Record<string, BacktestableParam[]> = {
  divergence_v1: [
    {
      key: "divergence_lookback",
      label: "divergence_lookback",
      defaultValues: [4, 8, 16, 32],
      min: 2, max: 100,
      description: "Pivot window. More values = noisier. Larger = rarer.",
    },
    {
      key: "max_holding_bars",
      label: "max_holding_bars",
      defaultValues: [15, 30, 60, 120],
      min: 1, max: 5000,
      description: "Time-stop in bars. Longer = more room for thesis to play out.",
    },
  ],
};
