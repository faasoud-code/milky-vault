// Types for the investments notebook: what you own (investments/holdings.md) and notes per stock.
// Only your own records: no live prices and never buy/sell advice.

/** One row of the holdings table. Numbers are null when the cell is empty. */
export interface Holding {
  ticker: string
  name: string
  shares: number | null
  /** Average price you paid per share. */
  avgCost: number | null
  currency: string
  /** Last price as typed in by you (the app does not fetch prices). */
  lastPrice: number | null
  /** When you typed that price, e.g. "2026-11-30". */
  priceDate: string
  /** Columns you added yourself (kept as they are). */
  extra: Record<string, string>
}

export interface HoldingsFile {
  /** "investments/holdings.md" */
  id: string
  exists: boolean
  holdings: Holding[]
}

/** "1.234,56" / "1,234.56" / "12,5" / "$190" -> a number (null when empty or unreadable). */
export function parseNumber(text: string): number | null {
  let s = text.replace(/[^\d.,-]/g, '')
  if (!/\d/.test(s)) return null
  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  if (lastComma >= 0 && lastDot >= 0) {
    // Both used: the last one is the decimal sign.
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (lastComma >= 0) {
    // Only commas: one comma is a decimal comma (Dutch/German "12,5"); several are thousands.
    s = s.match(/,/g)!.length === 1 ? s.replace(',', '.') : s.replace(/,/g, '')
  } else if ((s.match(/\./g) ?? []).length > 1) {
    s = s.replace(/\./g, '') // "1.234.567" (German thousands)
  }
  const n = Number(s)
  return isFinite(n) ? n : null
}

export const HOLDINGS_ID = 'investments/holdings.md'
export const INVESTMENTS_DIR = 'investments'
