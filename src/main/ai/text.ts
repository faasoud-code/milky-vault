// Note text prepared for the AI: plain text, no Markdown clutter.
import { markdownToPlain } from '../search/plainText'

export function plainForAi(markdown: string): string {
  return markdownToPlain(markdown).replace(/\n{3,}/g, '\n\n')
}
