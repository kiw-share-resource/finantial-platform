// Scanner types
export interface ScanResult {
  transactions?: ExtractedTransaction[]
  holdings?: ExtractedHolding[]
  cashBalances?: ExtractedCash[]
  metadata?: StatementMetadata
}

export interface ExtractedTransaction {
  date: string
  description: string
  amount: number
  currency: string
  foreignAmount?: number
  foreignCurrency?: string
  fxRate?: number
  fxFee?: number
  category?: string
}

export interface ExtractedHolding {
  assetName: string
  ticker: string
  quantity: number
  costBasis: number
  currentValue: number
  currency: string
  assetType: string
  unrealizedPnL?: number
}

export interface ExtractedCash {
  currency: string
  amount: number
  label: string
}

export interface StatementMetadata {
  dueDate?: string
  minPayment?: number
  creditLimit?: number
  availableCredit?: number
  billingPeriodStart?: string
  billingPeriodEnd?: string
}

// Dedup types
export type DedupStatus = 'new' | 'similar' | 'duplicate'

export interface DedupResult<T> {
  item: T
  status: DedupStatus
  existingMatch?: T
}

// Widget types
export interface WidgetConfig {
  id: string
  enabled: boolean
  order: number
  /** User-overridden size. If omitted, the widget uses its WidgetDefinition.size. */
  size?: 'full' | 'half' | 'inline'
}

export interface DashboardConfig {
  widgets: WidgetConfig[]
  preset: 'minimal' | 'balanced' | 'full' | 'custom'
}

export interface WidgetDefinition {
  id: string
  name: string
  description: string
  defaultEnabled: boolean
  alwaysOn?: boolean
  size: 'full' | 'half' | 'inline'
}

// Price types
export interface PriceData {
  symbol: string
  price: number
  currency: string
  date: Date
  source: string
}
