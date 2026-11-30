import { describe, expect, it } from 'vitest'
import { parseNumber, type Holding } from '../src/shared/investments'
import { cleanTicker, parseHoldings, writeHoldings } from '../src/main/investments/holdings'

const h = (ticker: string, extra: Partial<Holding> = {}): Holding => ({
  ticker,
  name: '',
  shares: null,
  avgCost: null,
  currency: '',
  lastPrice: null,
  priceDate: '',
  extra: {},
  ...extra
})

describe('holdings table', () => {
  it('reads numbers written the English, Dutch or German way', () => {
    expect(parseNumber('1,234.56')).toBe(1234.56)
    expect(parseNumber('1.234,56')).toBe(1234.56)
    expect(parseNumber('12,5')).toBe(12.5)
    expect(parseNumber('$ 190')).toBe(190)
    expect(parseNumber('1.234.567')).toBe(1234567)
    expect(parseNumber('')).toBeNull()
  })

  it('cleans tickers and wikilinks', () => {
    expect(cleanTicker('[[AAPL]]')).toBe('AAPL')
    expect(cleanTicker('[[asml.as\\|ASML]]')).toBe('ASML.AS')
    expect(cleanTicker(' msft ')).toBe('MSFT')
  })

  it('reads a hand-made Dutch table, keeping extra columns', () => {
    const md = `# Holdings\n\n| Symbool | Naam | Aantal | Aankoopprijs | Valuta | Opmerking |\n|---|---|--:|--:|---|---|\n| ASML | ASML Holding | 3 | 612,40 | eur | long term |\n\nText after.`
    expect(parseHoldings(md)).toEqual([
      h('ASML', { name: 'ASML Holding', shares: 3, avgCost: 612.4, currency: 'EUR', extra: { Opmerking: 'long term' } })
    ])
  })

  it('rewrites only the table and keeps the text around it', () => {
    const md = `---\ntitle: Holdings\n---\n# Holdings\n\nIntro text.\n\n| Ticker | Name |\n|---|---|\n| [[AAPL]] | Apple |\n\n## My thoughts\nKeep this.\n`
    const next = writeHoldings(md, [h('AAPL', { name: 'Apple', shares: 10, avgCost: 150, currency: 'USD' }), h('MSFT', { name: 'Micro|soft' })])
    expect(next).toContain('Intro text.')
    expect(next).toContain('## My thoughts\nKeep this.')
    expect(next).toContain('| [[AAPL]] | Apple | 10 | 150 | USD |  |  |')
    expect(parseHoldings(next).map((x) => [x.ticker, x.name])).toEqual([
      ['AAPL', 'Apple'],
      ['MSFT', 'Micro|soft']
    ])
  })

  it('adds a table to a file that has none', () => {
    const next = writeHoldings('# Holdings\n', [h('VWRL', { shares: 2.5 })])
    expect(parseHoldings(next)).toEqual([h('VWRL', { shares: 2.5 })])
  })
})
