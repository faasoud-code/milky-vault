// investments/holdings.md: what you own, as a normal Markdown table that you can also edit in
// Obsidian or any text editor. The app reads and rewrites only that table; the text around it
// stays exactly as you wrote it. Pure functions (tested in tests/investments.test.ts).
//
// | Ticker   | Name  | Shares | Avg cost | Currency | Last price | Price date |
// |----------|-------|-------:|---------:|----------|-----------:|------------|
// | [[AAPL]] | Apple | 10     | 150      | USD      | 190.1      | 2026-11-30 |
//
// The ticker is a [[wikilink]] to the stock's own note (investments/AAPL.md).
import { parseNumber, type Holding } from '@shared/investments'

type Column = 'ticker' | 'name' | 'shares' | 'avgCost' | 'currency' | 'lastPrice' | 'priceDate'

/** Column titles the app writes, in this order. */
const COLUMNS: Array<{ key: Column; title: string; numeric: boolean }> = [
  { key: 'ticker', title: 'Ticker', numeric: false },
  { key: 'name', title: 'Name', numeric: false },
  { key: 'shares', title: 'Shares', numeric: true },
  { key: 'avgCost', title: 'Avg cost', numeric: true },
  { key: 'currency', title: 'Currency', numeric: false },
  { key: 'lastPrice', title: 'Last price', numeric: true },
  { key: 'priceDate', title: 'Price date', numeric: false }
]

/** Other titles people use (also Dutch and German), so a hand-made table still works. */
const ALIASES: Record<string, Column> = {
  ticker: 'ticker', symbol: 'ticker', symbool: 'ticker',
  name: 'name', company: 'name', naam: 'name', bedrijf: 'name', unternehmen: 'name',
  shares: 'shares', quantity: 'shares', aantal: 'shares', anzahl: 'shares', stuks: 'shares', stück: 'shares',
  'avg cost': 'avgCost', 'average cost': 'avgCost', cost: 'avgCost', 'buy price': 'avgCost', aankoopprijs: 'avgCost', kaufpreis: 'avgCost', einstandskurs: 'avgCost',
  currency: 'currency', valuta: 'currency', währung: 'currency', waehrung: 'currency',
  'last price': 'lastPrice', price: 'lastPrice', koers: 'lastPrice', kurs: 'lastPrice', prijs: 'lastPrice', preis: 'lastPrice',
  'price date': 'priceDate', date: 'priceDate', datum: 'priceDate'
}

/** "[[AAPL]]", "[[AAPL\|Apple]]" or " aapl " -> "AAPL". */
export function cleanTicker(text: string): string {
  return text
    .replace(/^\s*\[\[/, '')
    .replace(/(\\?\|.*)?\]\]\s*$/, '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9.^-]/g, '')
    .slice(0, 15)
}

/** Splits "| a | b \| c |" into ["a", "b | c"]. */
function splitRow(line: string): string[] {
  const inner = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  return inner.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, '|').trim())
}

const isSeparator = (line: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line)

/** Where the holdings table is in the file: [first line, line after the last row), or null. */
function findTable(lines: string[]): { start: number; end: number; header: string[] } | null {
  for (let i = 0; i < lines.length - 1; i++) {
    if (!lines[i].trim().startsWith('|') || !isSeparator(lines[i + 1])) continue
    const header = splitRow(lines[i])
    if (!header.some((h) => ALIASES[h.toLowerCase()] === 'ticker')) continue
    let end = i + 2
    while (end < lines.length && lines[end].trim().startsWith('|')) end++
    return { start: i, end, header }
  }
  return null
}

/** Reads the holdings table from the text of holdings.md. */
export function parseHoldings(content: string): Holding[] {
  const lines = content.split('\n')
  const table = findTable(lines)
  if (!table) return []
  const holdings: Holding[] = []
  for (const line of lines.slice(table.start + 2, table.end)) {
    const cells = splitRow(line)
    const h: Holding = { ticker: '', name: '', shares: null, avgCost: null, currency: '', lastPrice: null, priceDate: '', extra: {} }
    table.header.forEach((title, i) => {
      const cell = cells[i] ?? ''
      const key = ALIASES[title.toLowerCase()]
      if (key === 'ticker') h.ticker = cleanTicker(cell)
      else if (key === 'shares' || key === 'avgCost' || key === 'lastPrice') h[key] = parseNumber(cell)
      else if (key === 'currency') h.currency = cell.toUpperCase()
      else if (key) h[key] = cell
      else if (title) h.extra[title] = cell
    })
    if (h.ticker || h.name) holdings.push(h)
  }
  return holdings
}

const cellText = (text: string) => text.replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|').trim()
const numberText = (n: number | null) => (n === null ? '' : String(n))

/** The holdings as Markdown table lines. Your own extra columns are kept at the end. */
export function holdingsTable(holdings: Holding[]): string[] {
  const extraTitles = [...new Set(holdings.flatMap((h) => Object.keys(h.extra)))]
  const head = [...COLUMNS.map((c) => c.title), ...extraTitles]
  const align = [...COLUMNS.map((c) => (c.numeric ? '---:' : '---')), ...extraTitles.map(() => '---')]
  const rows = holdings.map((h) => [
    h.ticker ? `[[${h.ticker}]]` : '',
    cellText(h.name),
    numberText(h.shares),
    numberText(h.avgCost),
    cellText(h.currency.toUpperCase()),
    numberText(h.lastPrice),
    cellText(h.priceDate),
    ...extraTitles.map((t) => cellText(h.extra[t] ?? ''))
  ])
  return [head, align, ...rows].map((cells) => `| ${cells.join(' | ')} |`)
}

/** Puts the holdings into the file text: replaces the old table, or adds one at the end. */
export function writeHoldings(content: string, holdings: Holding[]): string {
  const lines = content.split('\n')
  const table = findTable(lines)
  const newTable = holdingsTable(holdings)
  if (table) {
    lines.splice(table.start, table.end - table.start, ...newTable)
    return lines.join('\n')
  }
  return `${content.trimEnd()}\n\n${newTable.join('\n')}\n`
}

export const HOLDINGS_INTRO = `# Holdings

What I own. Prices are typed in by hand (they are not live) and this is my own record, not advice.
Each ticker links to its own note in this folder.
`
