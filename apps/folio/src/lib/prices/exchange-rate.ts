export async function fetchExchangeRates(): Promise<Record<string, number>> {
  const response = await fetch('https://api.exchangerate-api.com/v4/latest/THB')
  if (!response.ok) throw new Error('Failed to fetch exchange rates')
  const data = await response.json()
  const rates: Record<string, number> = {}
  for (const [currency, rate] of Object.entries(data.rates)) {
    rates[currency] = 1 / (rate as number)
  }
  return rates
}
