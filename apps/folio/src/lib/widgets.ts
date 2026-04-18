import type { WidgetDefinition } from '@/types'

export const WIDGET_DEFINITIONS: WidgetDefinition[] = [
  { id: 'net-worth', name: 'Net Worth', description: 'Total value + monthly change', defaultEnabled: true, alwaysOn: true, size: 'full' },
  { id: 'asset-breakdown', name: 'Asset Breakdown', description: 'Cash, investments, cards, gold', defaultEnabled: true, size: 'full' },
  { id: 'portfolio-area', name: 'Portfolio Chart', description: 'Area chart — value over time', defaultEnabled: true, size: 'full' },
  { id: 'allocation-donut', name: 'Allocation Donut', description: 'Category breakdown circle', defaultEnabled: true, size: 'half' },
  { id: 'platform-treemap', name: 'Platform Treemap', description: 'Platform distribution', defaultEnabled: false, size: 'half' },
  { id: 'composition-stacked', name: 'Composition', description: 'Portfolio composition over time', defaultEnabled: false, size: 'full' },
  { id: 'waterfall', name: 'Net Worth Waterfall', description: 'Monthly change breakdown', defaultEnabled: false, size: 'half' },
  { id: 'health-radar', name: 'Portfolio Health', description: 'Diversification, risk, growth score', defaultEnabled: false, size: 'half' },
  { id: 'savings-gauge', name: 'Savings Rate', description: 'Gauge — monthly savings %', defaultEnabled: true, size: 'half' },
  { id: 'income-expense-bar', name: 'Income vs Expense', description: 'Monthly bar chart', defaultEnabled: true, size: 'full' },
  { id: 'spending-heatmap', name: 'Spending Heatmap', description: 'Calendar view of daily expenses', defaultEnabled: false, size: 'full' },
  { id: 'risk-return-scatter', name: 'Risk vs Return', description: 'Scatter plot per asset', defaultEnabled: false, size: 'half' },
  { id: 'recent-transactions', name: 'Recent Transactions', description: 'Last few transactions across accounts', defaultEnabled: true, size: 'full' },
  { id: 'txn-explorer', name: 'Transactions Explorer', description: 'Filter spending/income by account type and tag', defaultEnabled: true, size: 'full' },
  { id: 'txn-heatmap', name: 'Transactions Heatmap', description: 'Calendar heatmap with account + tag filters', defaultEnabled: true, size: 'full' },
  { id: 'quick-actions', name: 'Quick Actions', description: 'Upload, add investment, add account', defaultEnabled: true, size: 'full' },
]

export const PRESETS = {
  minimal: ['net-worth', 'asset-breakdown', 'recent-transactions', 'quick-actions'],
  balanced: ['net-worth', 'asset-breakdown', 'portfolio-area', 'allocation-donut', 'income-expense-bar', 'savings-gauge', 'recent-transactions', 'quick-actions'],
  full: WIDGET_DEFINITIONS.map((w) => w.id),
}
