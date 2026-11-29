// Shows Markdown text (a note, or an AI answer) with working links:
// links to notes open them, links to vault files open the file, web links open the browser.
import Markdown, { defaultUrlTransform } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { FILE_LINK_PREFIX, NOTE_LINK_PREFIX, VAULT_IMAGE_PREFIX } from '@shared/api'

/** Lets our own vault:// image addresses through; everything else gets the normal safety check. */
function safeUrl(url: string): string {
  if (url.startsWith(VAULT_IMAGE_PREFIX)) return url
  return defaultUrlTransform(url)
}

export function NoteMarkdown({ markdown, onOpenNote }: { markdown: string; onOpenNote(id: string): void }) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      urlTransform={safeUrl}
      components={{
        a: ({ href, children }) => (
          <a
            href={href}
            onClick={(e) => {
              e.preventDefault()
              if (!href) return
              if (href.startsWith(NOTE_LINK_PREFIX)) onOpenNote(decodeURIComponent(href.slice(NOTE_LINK_PREFIX.length)))
              else if (href.startsWith(FILE_LINK_PREFIX)) window.vault.openVaultFile(decodeURI(href.slice(FILE_LINK_PREFIX.length)))
              else if (/^https?:\/\//i.test(href)) window.vault.openExternal(href)
            }}
          >
            {children}
          </a>
        ),
        // Only images from inside the vault are shown (nothing is loaded from the internet).
        img: ({ src, alt }) =>
          typeof src === 'string' && src.startsWith(VAULT_IMAGE_PREFIX) ? (
            <img src={src} alt={alt ?? ''} loading="lazy" />
          ) : (
            <span className="muted">[image{alt ? `: ${alt}` : ''}]</span>
          )
      }}
    >
      {markdown}
    </Markdown>
  )
}
