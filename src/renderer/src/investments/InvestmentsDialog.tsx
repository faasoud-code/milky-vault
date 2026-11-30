// The investments notebook: what you own (saved as the table in investments/holdings.md) and a
// note per stock (investments/<TICKER>.md). Prices are typed in by you; the app never gives advice.
import { useEffect, useMemo, useState } from 'react'
import { HOLDINGS_ID, INVESTMENTS_DIR, parseNumber, type Holding } from '@shared/investments'
import type { NoteMeta } from '@shared/types'
import { Modal } from '../components/Modal'
import { costOf, formatAmount, formatPercent, totalsByCurrency, valueOf } from './holdingMath'

/** A row while editing: numbers stay text until you save, so "12," doesn't jump around while typing. */
interface Row {
  key: number
  ticker: string
  name: string
  shares: string
  avgCost: string
  currency: string
  lastPrice: string
  priceDate: string
  extra: Record<string, string>
}

const today = () => new Date().toLocaleDateString('sv') // "2026-11-30"
const text = (n: number | null) => (n === null ? '' : String(n))
let nextKey = 1

const toRow = (h: Holding): Row => ({
  key: nextKey++,
  ticker: h.ticker,
  name: h.name,
  shares: text(h.shares),
  avgCost: text(h.avgCost),
  currency: h.currency,
  lastPrice: text(h.lastPrice),
  priceDate: h.priceDate,
  extra: h.extra
})
const toHolding = (r: Row): Holding => ({
  ticker: r.ticker.trim().toUpperCase(),
  name: r.name.trim(),
  shares: parseNumber(r.shares),
  avgCost: parseNumber(r.avgCost),
  currency: r.currency.trim().toUpperCase(),
  lastPrice: parseNumber(r.lastPrice),
  priceDate: r.priceDate.trim(),
  extra: r.extra
})

interface Props {
  notes: NoteMeta[]
  canEdit: boolean
  onOpenNote(id: string): void
  onAskAi(question: string): void
  notify(text: string, tone?: 'info' | 'success' | 'warning' | 'error'): void
  onClose(): void
}

export function InvestmentsDialog({ notes, canEdit, onOpenNote, onAskAi, notify, onClose }: Props) {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [saved, setSaved] = useState('[]') // what's in the file, to know if there are unsaved changes
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    window.vault.holdingsGet().then(
      (file) => {
        setRows(file.holdings.map(toRow))
        setSaved(JSON.stringify(file.holdings))
      },
      () => setRows([])
    )
  }, [])

  const holdings = useMemo(() => (rows ?? []).map(toHolding).filter((h) => h.ticker || h.name), [rows])
  const dirty = rows !== null && JSON.stringify(holdings) !== saved
  const totals = useMemo(() => totalsByCurrency(holdings), [holdings])

  /** Stock notes by ticker: investments/AAPL.md -> "AAPL" (not case-sensitive). */
  const stockNotes = useMemo(() => {
    const map = new Map<string, NoteMeta>()
    for (const n of notes) {
      if (!n.id.startsWith(`${INVESTMENTS_DIR}/`) || n.id === HOLDINGS_ID || n.tags.includes('flashcards')) continue
      map.set(n.id.split('/').pop()!.replace(/\.md$/i, '').toUpperCase(), n)
    }
    return map
  }, [notes])
  const otherNotes = [...stockNotes.entries()].filter(([t]) => !holdings.some((h) => h.ticker === t))

  const update = (key: number, change: Partial<Row>) =>
    setRows((rs) =>
      (rs ?? []).map((r) => {
        if (r.key !== key) return r
        const next = { ...r, ...change }
        if (change.lastPrice !== undefined) next.priceDate = change.lastPrice.trim() ? today() : '' // a new price is from today
        return next
      })
    )

  async function save(): Promise<boolean> {
    setBusy(true)
    try {
      await window.vault.holdingsSave(holdings)
      setSaved(JSON.stringify(holdings))
      notify('Holdings saved to investments/holdings.md', 'success')
      return true
    } catch (e) {
      notify(`Could not save: ${(e as Error).message}`, 'error')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function openStock(row: Row) {
    const ticker = row.ticker.trim().toUpperCase()
    const existing = stockNotes.get(ticker)
    if (dirty && !(await save())) return
    try {
      const id = existing?.id ?? (await window.vault.stockNoteCreate(ticker, row.name))
      onClose()
      onOpenNote(id)
    } catch (e) {
      notify((e as Error).message, 'error')
    }
  }

  const close = () => {
    if (dirty && !window.confirm('You have unsaved changes in your holdings. Close without saving?')) return
    onClose()
  }

  const footer = (
    <>
      <span className="modal__hint muted">Your own records. Prices are typed in by you, not live. No buy or sell advice.</span>
      <button
        className="button"
        disabled={holdings.length === 0 && stockNotes.size === 0}
        onClick={() => {
          onClose()
          onAskAi('Give me an overview of my holdings and what my stock notes say about each company.')
        }}
        title="Opens the chat. It summarizes your notes; it never gives buy or sell advice."
      >
        ✦ Ask AI
      </button>
      {canEdit && (
        <button className="button button--primary" disabled={!dirty || busy} onClick={save}>
          {busy ? 'Saving…' : dirty ? 'Save' : 'Saved'}
        </button>
      )}
    </>
  )

  return (
    <Modal title="Investments" onClose={close} width={980} footer={footer}>
      {!canEdit && <p className="muted small">Demo mode: your real holdings are not shown.</p>}
      {rows !== null && rows.length === 0 && canEdit && (
        <p className="muted">
          No holdings yet. Add the stocks or funds you own; the list is saved as a normal table in <code>{HOLDINGS_ID}</code>.
        </p>
      )}

      {rows !== null && rows.length > 0 && (
        <div className="holdings-scroll">
          <table className="holdings">
            <thead>
              <tr>
                <th>Ticker</th>
                <th>Name</th>
                <th className="num">Shares</th>
                <th className="num">Avg cost</th>
                <th>Currency</th>
                <th className="num">Last price</th>
                <th className="num">Value</th>
                <th className="num">Gain</th>
                <th>Note</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const h = toHolding(r)
                const value = valueOf(h)
                const cost = costOf(h)
                const gain = value === null || !cost ? null : (value - cost) / cost
                const note = stockNotes.get(h.ticker)
                return (
                  <tr key={r.key}>
                    <td>
                      <input className="field field--cell field--ticker" value={r.ticker} placeholder="AAPL" disabled={!canEdit} onChange={(e) => update(r.key, { ticker: e.target.value })} />
                    </td>
                    <td>
                      <input className="field field--cell" value={r.name} placeholder="Apple" disabled={!canEdit} onChange={(e) => update(r.key, { name: e.target.value })} />
                    </td>
                    <td>
                      <input className="field field--cell num" inputMode="decimal" value={r.shares} disabled={!canEdit} onChange={(e) => update(r.key, { shares: e.target.value })} />
                    </td>
                    <td>
                      <input className="field field--cell num" inputMode="decimal" value={r.avgCost} disabled={!canEdit} onChange={(e) => update(r.key, { avgCost: e.target.value })} />
                    </td>
                    <td>
                      <input className="field field--cell field--currency" value={r.currency} placeholder="EUR" maxLength={3} disabled={!canEdit} onChange={(e) => update(r.key, { currency: e.target.value.toUpperCase() })} />
                    </td>
                    <td title={r.priceDate ? `Typed in on ${r.priceDate}` : 'Type the current price to see value and gain'}>
                      <input className="field field--cell num" inputMode="decimal" value={r.lastPrice} disabled={!canEdit} onChange={(e) => update(r.key, { lastPrice: e.target.value })} />
                    </td>
                    <td className="num">{value === null ? <span className="muted">—</span> : formatAmount(value, h.currency || '?')}</td>
                    <td className={`num ${gain === null ? '' : gain >= 0 ? 'is-gain' : 'is-loss'}`}>{gain === null ? <span className="muted">—</span> : formatPercent(gain)}</td>
                    <td>
                      {h.ticker && (note || canEdit) && (
                        <button className="text-button" onClick={() => openStock(r)} title={note ? `Open ${note.id}` : `Make ${INVESTMENTS_DIR}/${h.ticker}.md`}>
                          {note ? 'Open' : '+ Note'}
                        </button>
                      )}
                    </td>
                    <td>
                      {canEdit && (
                        <button className="icon-button icon-button--small" title="Remove from the list" aria-label="Remove" onClick={() => setRows((rs) => (rs ?? []).filter((x) => x.key !== r.key))}>
                          ✕
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {canEdit && (
        <button
          className="button button--small holdings-add"
          onClick={() => setRows((rs) => [...(rs ?? []), toRow({ ticker: '', name: '', shares: null, avgCost: null, currency: rs?.at(-1)?.currency ?? 'EUR', lastPrice: null, priceDate: '', extra: {} })])}
        >
          + Add stock
        </button>
      )}

      {totals.length > 0 && (
        <section className="settings-section holdings-totals">
          <h3>Totals</h3>
          {totals.map((t) => {
            const gain = t.costOfPriced ? (t.value - t.costOfPriced) / t.costOfPriced : null
            return (
              <p key={t.currency}>
                <strong>{t.currency}</strong>: paid {formatAmount(t.cost, t.currency)}
                {t.value > 0 && (
                  <>
                    {' '}
                    · worth {formatAmount(t.value, t.currency)}
                    {gain !== null && <span className={gain >= 0 ? 'is-gain' : 'is-loss'}> ({formatPercent(gain)})</span>}
                  </>
                )}
                {t.unpriced > 0 && <span className="muted"> · {t.unpriced} without a price</span>}
              </p>
            )
          })}
          {totals.length > 1 && <p className="muted small">Currencies are shown separately: the app doesn't know exchange rates.</p>}
        </section>
      )}

      {otherNotes.length > 0 && (
        <section className="settings-section">
          <h3>Other notes in investments</h3>
          <div className="tags">
            {otherNotes.map(([ticker, n]) => (
              <button
                key={n.id}
                className="link-chip"
                onClick={() => {
                  if (dirty && !window.confirm('You have unsaved changes in your holdings. Leave without saving?')) return
                  onClose()
                  onOpenNote(n.id)
                }}
              >
                {n.title || ticker}
              </button>
            ))}
          </div>
        </section>
      )}
    </Modal>
  )
}
