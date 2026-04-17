export function getBankPrompt(): string {
  return `Extract all transactions from this bank statement PDF. Return JSON:
{
  "transactions": [
    { "date": "YYYY-MM-DD", "description": "merchant or transfer description", "amount": number (negative for expenses, positive for income), "currency": "THB" }
  ]
}
Only return valid JSON. No markdown, no explanation.`
}

export function getCreditCardPrompt(): string {
  return `Extract all transactions from this credit card statement. Return JSON:
{
  "transactions": [
    {
      "date": "YYYY-MM-DD",
      "description": "merchant or transfer description",
      "amount": number (negative for expenses, positive for payments/credits),
      "currency": "THB",
      "foreignAmount": number or null,
      "foreignCurrency": "string or null",
      "fxRate": number or null,
      "fxFee": number or null
    }
  ],
  "metadata": {
    "dueDate": "YYYY-MM-DD or null",
    "minPayment": number or null,
    "creditLimit": number or null,
    "availableCredit": number or null,
    "billingPeriodStart": "YYYY-MM-DD or null",
    "billingPeriodEnd": "YYYY-MM-DD or null"
  }
}
Only return valid JSON. No markdown, no explanation.`
}

export function getInvestmentPrompt(): string {
  return `Extract all holdings and cash balances from this investment statement. This may be multiple screenshots — combine all data found across images. Return JSON:
{
  "holdings": [
    {
      "assetName": "full name of the asset",
      "ticker": "ticker symbol or empty string",
      "quantity": number,
      "costBasis": number,
      "currentValue": number,
      "currency": "currency code",
      "assetType": "stock | bond | etf | mutual_fund | crypto | other",
      "unrealizedPnL": number or null
    }
  ],
  "cashBalances": [
    {
      "currency": "currency code",
      "amount": number,
      "label": "account or wallet label"
    }
  ]
}
Only return valid JSON. No markdown, no explanation.`
}
