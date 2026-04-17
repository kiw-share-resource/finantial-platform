export function convertToTHB(amount: number, currency: string, rates: Record<string, number>): number {
  if (currency === 'THB') return amount
  const rate = rates[currency]
  if (!rate) throw new Error(`No exchange rate for ${currency}`)
  return amount * rate
}

export function formatCurrency(amount: number, currency: string): string {
  const abs = Math.abs(amount)
  const sign = amount < 0 ? '-' : ''
  switch (currency) {
    case 'THB': return `${sign}฿${abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    case 'USD': return `${sign}$${abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    default: return `${sign}${currency} ${abs.toLocaleString('en-US', { minimumFractionDigits: 2 })}`
  }
}

export function formatThb(amount: number): string {
  return formatCurrency(amount, 'THB')
}
