export interface StrategyInfo {
  id: string;           // URL segment
  name: string;         // Display name for eyebrow labels
  defaultSymbol: string;
}

export const STRATEGIES: Record<string, StrategyInfo> = {
  "order-flow": {
    id: "order-flow",
    name: "Order Flow",
    defaultSymbol: "BTCUSDT",
  },
};

export function getStrategy(id: string): StrategyInfo | undefined {
  return STRATEGIES[id];
}
