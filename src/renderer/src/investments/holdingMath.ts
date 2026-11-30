// Simple sums for the holdings table: cost, value and gain, per currency (never mixed,
// because the app doesn't know exchange rates). Plain facts from your numbers, no advice.
import type { Holding } from '@shared/investments'

export interface CurrencyTotal {
  currency: string
  cost: number
  /** Value of the holdings that have a last price (and their cost, to compare fairly). */
  value: number
  costOfPriced: number
  /** Holdings without a last price (not in `value`). */
  unpriced: number
}

export const costOf = (h: Holding) => (h.shares ?? 0) * (h.avgCost ?? 0)
export const valueOf = (h: Holding) => (h.lastPrice === null || h.shares === null ? null : h.shares * h.lastPrice)

export function totalsByCurrency(holdings: Holding[]): CurrencyTotal[] {
  const map = new Map<string, CurrencyTotal>()
  for (const h of holdings) {
    const currency = h.currency || '?'
    const t = map.get(currency) ?? { currency, cost: 0, value: 0, costOfPriced: 0, unpriced: 0 }
    t.cost += costOf(h)
    const value = valueOf(h)
    if (value === null) t.unpriced++
    else {
      t.value += value
      t.costOfPriced += costOf(h)
    }
    map.set(currency, t)
  }
  return [...map.values()].sort((a, b) => b.cost - a.cost)
}

/** 1234.5 + "EUR" -> "€1,234.50" (just the number when the currency code is unknown). */
export function formatAmount(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount)
  } catch {
    return `${amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}${currency && currency !== '?' ? ` ${currency}` : ''}`
  }
}

/** +12.3% / −4.0% */
export function formatPercent(fraction: number): string {
  const sign = fraction > 0 ? '+' : fraction < 0 ? '−' : ''
  return `${sign}${Math.abs(fraction * 100).toFixed(1)}%`
}
