// Answers the window's investments requests: read/save the holdings table, make a stock note.
// No AI and no internet here: prices are typed in by you, and the app never gives advice.
import { ipcMain } from 'electron'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import matter from 'gray-matter'
import { IPC } from '@shared/api'
import { HOLDINGS_ID, INVESTMENTS_DIR, type Holding, type HoldingsFile } from '@shared/investments'
import { buildNote, localTimestamp } from '../import/noteFiles'
import { commitAll } from '../vault/git'
import type { VaultSource } from '../vault/service'
import { cleanTicker, HOLDINGS_INTRO, parseHoldings, writeHoldings } from './holdings'

const str = (v: unknown, max = 200) => String(v ?? '').slice(0, max)
const num = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : null)

/** Checks a holding coming from the window. */
function cleanHolding(h: Partial<Holding> | undefined): Holding {
  const extra: Record<string, string> = {}
  for (const [k, v] of Object.entries(h?.extra ?? {}).slice(0, 20)) extra[str(k, 60)] = str(v)
  return {
    ticker: cleanTicker(str(h?.ticker, 30)),
    name: str(h?.name),
    shares: num(h?.shares),
    avgCost: num(h?.avgCost),
    currency: str(h?.currency, 10).toUpperCase().replace(/[^A-Z]/g, ''),
    lastPrice: num(h?.lastPrice),
    priceDate: str(h?.priceDate, 30),
    extra
  }
}

/** The text of a new stock note: a few headings to fill in. */
export function stockNoteText(ticker: string, name: string): string {
  const title = name ? `${name} (${ticker})` : ticker
  const body = `# ${title}

## What the company does


## Why I follow it


## Risks


## Journal
- ${localTimestamp().slice(0, 10)}: started this note.

Back to [[holdings]].
`
  return matter.stringify(body, { title, ticker, tags: ['stock'], created: localTimestamp() })
}

export function setupInvestments(source: VaultSource): void {
  const holdingsPath = () => {
    if (!source.writableDir) throw new Error('Demo mode: nothing can be saved.')
    return join(source.writableDir, HOLDINGS_ID)
  }

  ipcMain.handle(IPC.holdingsGet, async (): Promise<HoldingsFile> => {
    if (!source.writableDir) return { id: HOLDINGS_ID, exists: false, holdings: [] }
    try {
      return { id: HOLDINGS_ID, exists: true, holdings: parseHoldings(await readFile(holdingsPath(), 'utf8')) }
    } catch {
      return { id: HOLDINGS_ID, exists: false, holdings: [] }
    }
  })

  ipcMain.handle(IPC.holdingsSave, async (_e, list: unknown) => {
    const path = holdingsPath()
    const holdings = (Array.isArray(list) ? list : []).slice(0, 500).map(cleanHolding).filter((h) => h.ticker || h.name)
    const before = existsSync(path)
      ? await readFile(path, 'utf8')
      : buildNote({ title: 'Holdings', subject: INVESTMENTS_DIR, tags: ['investments'] }, HOLDINGS_INTRO)
    await mkdir(join(source.writableDir!, INVESTMENTS_DIR), { recursive: true })
    await writeFile(path, writeHoldings(before, holdings))
    await commitAll(source.writableDir!, 'Update holdings').catch(() => false)
  })

  /** Makes investments/<TICKER>.md (or returns the existing one). */
  ipcMain.handle(IPC.stockNoteCreate, async (_e, rawTicker: unknown, rawName: unknown): Promise<string> => {
    const dir = source.writableDir
    if (!dir) throw new Error('Demo mode: nothing can be saved.')
    const ticker = cleanTicker(str(rawTicker, 30))
    if (!ticker) throw new Error('Type a ticker first, e.g. AAPL.')
    const id = `${INVESTMENTS_DIR}/${ticker}.md`
    const path = join(dir, id)
    if (!existsSync(path)) {
      await mkdir(join(dir, INVESTMENTS_DIR), { recursive: true })
      await writeFile(path, stockNoteText(ticker, str(rawName).trim()), { flag: 'wx' })
      await commitAll(dir, `Add stock note: ${ticker}`).catch(() => false)
    }
    return id
  })
}
