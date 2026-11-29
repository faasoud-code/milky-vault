// Chat with your vault: the app's search finds relevant pieces of notes, Claude answers from
// them (and may open more notes itself, read-only), citing the notes it used.
import type { ChatEvent, ChatTurn } from '@shared/ai'
import { CHAT_EXCERPTS } from '../config'
import type { SearchIndex } from '../search/SearchIndex'
import type { AiService } from './AiService'
import { CHAT_SYSTEM, chatPrompt } from './prompts'

export async function answerQuestion(
  deps: { ai: AiService; search: SearchIndex },
  question: string,
  history: ChatTurn[],
  emit: (event: ChatEvent) => void,
  signal: AbortSignal
): Promise<void> {
  emit({ type: 'status', text: 'Searching your notes…' })
  // Use the last question too, so follow-ups like "and what about Napoleon?" still find context.
  const lastUser = [...history].reverse().find((t) => t.role === 'user')?.text ?? ''
  const excerpts = await deps.search.retrieve(`${question} ${lastUser}`.trim(), CHAT_EXCERPTS)
  emit({ type: 'status', text: excerpts.length ? `Reading ${new Set(excerpts.map((e) => e.id)).size} notes…` : 'Thinking…' })

  const result = await deps.ai.run({
    feature: 'chat',
    tier: 'chat',
    system: CHAT_SYSTEM,
    prompt: chatPrompt({ question, history, excerpts }),
    readVault: true,
    signal,
    onProgress: (p) => {
      if (p.type === 'text') emit({ type: 'text', delta: p.delta })
      else emit({ type: 'status', text: `${p.description}…` })
    }
  })
  emit({ type: 'done', text: result.text })
}
