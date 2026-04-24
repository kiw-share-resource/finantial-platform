import type { WidgetDefinition, WidgetConfig } from '@/types'

export const BACKTEST_WIDGET_DEFINITIONS: WidgetDefinition[] = [
  { id: 'bt-verdict',       name: 'Verdict',             description: 'Auto-derived diagnosis + tuning suggestion', defaultEnabled: true, alwaysOn: true,  size: 'full' },
  { id: 'bt-stats',         name: 'Top-line stats',      description: 'Final equity, sharpe, win rate, etc.',      defaultEnabled: true, alwaysOn: true,  size: 'full' },
  { id: 'bt-equity',        name: 'Equity curve',        description: 'Line chart with drawdown envelope',         defaultEnabled: true,                    size: 'half' },
  { id: 'bt-entry-scatter', name: 'Entry quality',       description: 'cvd_slope_n vs trade pnl',                  defaultEnabled: true,                    size: 'half' },
  { id: 'bt-exit-reason',   name: 'Exit reason',         description: 'Why losing trades exited',                   defaultEnabled: true,                    size: 'half' },
  { id: 'bt-side-baseline', name: 'Side + baseline',     description: 'Long / short / buy-and-hold breakdown',     defaultEnabled: true,                    size: 'half' },
  { id: 'bt-trades',        name: 'Trades',              description: 'Full sortable trade table',                  defaultEnabled: true,                    size: 'full' },
]

export function buildDefaultBacktestConfigs(): WidgetConfig[] {
  return BACKTEST_WIDGET_DEFINITIONS.map((def, i) => ({
    id: def.id,
    enabled: def.defaultEnabled,
    order: i,
  }))
}

export function mergeBacktestConfigs(saved: WidgetConfig[]): WidgetConfig[] {
  const known = new Set(BACKTEST_WIDGET_DEFINITIONS.map((d) => d.id))
  const savedById = new Map(saved.map((c) => [c.id, c]))
  const merged: WidgetConfig[] = []
  for (const c of saved) {
    if (known.has(c.id)) merged.push({ ...c, order: merged.length })
  }
  for (const def of BACKTEST_WIDGET_DEFINITIONS) {
    if (!savedById.has(def.id)) {
      merged.push({ id: def.id, enabled: def.defaultEnabled, order: merged.length })
    }
  }
  return merged
}
