// Bottom line of the search box: how ready "search by meaning" is.
import type { SearchStatus } from '@shared/types'

export function SearchStatusLine({ status }: { status: SearchStatus | null }) {
  if (!status) return null
  let text: string
  switch (status.meaning) {
    case 'ready':
      text = `Words + meaning · ${status.notes.toLocaleString()} notes indexed`
      break
    case 'loading':
      text = 'Words ready · preparing search by meaning (first time: downloading a small model)…'
      break
    case 'indexing':
      text = `Words ready · learning meaning ${Math.floor((status.embedded / Math.max(status.total, 1)) * 100)}%`
      break
    case 'error':
      text = status.message ?? 'Search by meaning is unavailable; word search works.'
      break
    default:
      text = 'Word search'
  }
  return <span className={`search__status search__status--${status.meaning}`}>{text}</span>
}
