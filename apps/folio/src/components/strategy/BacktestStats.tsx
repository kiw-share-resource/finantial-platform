"use client";

export interface BacktestStatsValues {
  final_equity: string;
  sharpe: number;
  max_drawdown_pct: number;
  win_rate: number;
  profit_factor: number;
  trade_count: number;
}

export interface BacktestStatsProps {
  stats: BacktestStatsValues | null;
}

function Card({ label, value }: { label: string; value: string }) {
  return (
    <article
      style={{
        background: "var(--card)",
        border: "1px solid var(--border)",
        borderRadius: 6,
        padding: "12px 14px",
      }}
    >
      <div
        style={{
          fontSize: 10,
          textTransform: "uppercase",
          letterSpacing: "0.12em",
          color: "var(--text-muted)",
          fontWeight: 500,
          marginBottom: 4,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 20,
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          fontVariantNumeric: "tabular-nums",
          color: "var(--text)",
        }}
      >
        {value}
      </div>
    </article>
  );
}

export function BacktestStats({ stats }: BacktestStatsProps) {
  const v = (fn: () => string) => (stats ? fn() : "—");
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(3, 1fr)",
        gap: 12,
      }}
    >
      <Card label="Final equity" value={v(() => stats!.final_equity)} />
      <Card label="Sharpe"        value={v(() => stats!.sharpe.toFixed(2))} />
      <Card label="Max drawdown"  value={v(() => `${(stats!.max_drawdown_pct * 100).toFixed(1)}%`)} />
      <Card label="Win rate"      value={v(() => `${(stats!.win_rate * 100).toFixed(0)}%`)} />
      <Card label="Profit factor" value={v(() => (isFinite(stats!.profit_factor) ? stats!.profit_factor.toFixed(2) : "∞"))} />
      <Card label="Trades"        value={v(() => String(stats!.trade_count))} />
    </div>
  );
}
