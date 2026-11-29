// Shows a search snippet with the matched words highlighted.
import { SNIPPET_MARK_END, SNIPPET_MARK_START } from '@shared/types'

export function Highlight({ text }: { text: string }) {
  const parts = text.split(new RegExp(`(${SNIPPET_MARK_START}[^${SNIPPET_MARK_END}]*${SNIPPET_MARK_END})`))
  return (
    <>
      {parts.map((part, i) =>
        part.startsWith(SNIPPET_MARK_START) ? <mark key={i}>{part.slice(1, -1)}</mark> : <span key={i}>{part}</span>
      )}
    </>
  )
}
