import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { openAppDb } from '../src/main/appDb'
import { AiService } from '../src/main/ai/AiService'
import { BackgroundQueue } from '../src/main/ai/BackgroundQueue'
import { LineSplitter, parseCliLine, type CliEvent } from '../src/main/ai/claudeStream'
import { limitFromErrorText, limitFromReport, limitsFromReport } from '../src/main/ai/limits'
import { AiError, type AiProvider, type AiRequest, type AiResult } from '../src/main/ai/provider'
import { cleanTag, readTaggingAnswer } from '../src/main/ai/tagging'
import { periodStarts } from '../src/main/ai/usageLog'
import { SettingsStore } from '../src/main/settings'
import { addRelatedSection, moveNote, updateNote } from '../src/main/vault/noteEdit'

const fixture = (name: string) => join(__dirname, 'fixtures', name)

describe('reading Claude Code output', () => {
  const events: CliEvent[] = readFileSync(fixture('claude-stream.jsonl'), 'utf8')
    .split('\n')
    .flatMap(parseCliLine)

  it('sees the locked-down start, the streamed text, the limits and the result', () => {
    const init = events.find((e) => e.kind === 'init')
    expect(init).toMatchObject({ kind: 'init', tools: ['Glob', 'Grep', 'Read'], apiKeySource: 'none' })
    const text = events.filter((e) => e.kind === 'text').map((e) => (e as { delta: string }).delta).join('')
    expect(text).toBe('Hello there, friend!')
    const result = events.find((e) => e.kind === 'result')
    expect(result).toMatchObject({ kind: 'result', result: { isError: false, text: 'Hello there, friend!', model: 'claude-haiku-5-5' } })
    expect(events.some((e) => e.kind === 'rateLimit')).toBe(true)
  })

  it('reads structured (JSON schema) answers', () => {
    const r = parseCliLine(readFileSync(fixture('claude-structured.json'), 'utf8').replace(/\n/g, ' '))[0]
    expect(r).toMatchObject({ kind: 'result', result: { structured: { subject: 'Geschichte' } } })
  })

  it('splits a stream into whole lines', () => {
    const s = new LineSplitter()
    expect(s.push('{"a":1}\n{"b"')).toEqual(['{"a":1}'])
    expect(s.push(':2}\n')).toEqual(['{"b":2}'])
    expect(parseCliLine('not json')).toEqual([])
  })
})

describe('Pro limits', () => {
  const info = {
    status: 'allowed',
    unifiedWindows: { five_hour: { utilization: 0.58, resetsAt: 1796001000, status: 'allowed' }, seven_day: { utilization: 0.15, resetsAt: 1796173200 } }
  }
  it('reads usage windows', () => {
    const l = limitsFromReport(info, 5)
    expect(l.fiveHour).toEqual({ utilization: 0.58, resetsAt: 1796001000000 })
    expect(l.sevenDay?.utilization).toBe(0.15)
    expect(limitFromReport(info)).toBeNull()
  })
  it('detects a reached limit with its reset time', () => {
    const hit = limitFromReport({ ...info, unifiedWindows: { five_hour: { utilization: 1, resetsAt: 1796001000, status: 'rejected' } } })
    expect(hit?.resetsAt).toBe(1796001000000)
    expect(hit?.message).toMatch(/5-hour limit is reached/)
    expect(limitFromErrorText('Claude AI usage limit reached|1796001000')?.resetsAt).toBe(1796001000000)
    expect(limitFromErrorText('some other error')).toBeNull()
  })
})

describe('tagging answers', () => {
  it('keeps only sensible values', () => {
    const r = readTaggingAnswer({ subject: ' school/history ', tags: ['#Weimar Republic', 'inflation', 'Inflation', ''], summary: 'Kurz.', related: [2, 9, 2, 'x'] }, ['a.md', 'b.md'])
    expect(r).toEqual({ subject: 'school/history', tags: ['weimar-republic', 'inflation'], summary: 'Kurz.', related: ['b.md'] })
    expect(readTaggingAnswer(null, [])).toBeNull()
    expect(cleanTag('Französische Revolution!')).toBe('französische-revolution')
  })
})

describe('editing notes', () => {
  let vault: string
  beforeAll(async () => {
    vault = await mkdtemp(join(tmpdir(), 'milky-ai-'))
    await mkdir(join(vault, 'inbox'))
    await writeFile(join(vault, 'inbox/weimar.md'), '---\ntitle: Weimar\ntags: [mine]\n---\nText\n')
  })
  afterAll(() => rm(vault, { recursive: true, force: true }))

  it('adds a Related section once', () => {
    const once = addRelatedSection('Body', ['inflation', 'versailles'])
    expect(once).toBe('Body\n\n## Related\n- [[inflation]]\n- [[versailles]]\n')
    expect(addRelatedSection(once, ['inflation'])).toBe(once)
    expect(addRelatedSection(once, ['ww1'])).toBe(once.trimEnd() + '\n- [[ww1]]\n')
  })
  it('updates frontmatter and moves notes without overwriting', async () => {
    await updateNote(vault, 'inbox/weimar.md', (data, body) => ({ data: { ...data, summary: 'S' }, body }))
    expect(await readFile(join(vault, 'inbox/weimar.md'), 'utf8')).toContain('summary: S')
    const id = await moveNote(vault, 'inbox/weimar.md', 'School/History')
    expect(id).toBe('school/history/weimar.md')
    await writeFile(join(vault, 'inbox/weimar.md'), 'again')
    expect(await moveNote(vault, 'inbox/weimar.md', 'school/history')).toBe('school/history/weimar-2.md')
    await expect(moveNote(vault, '../outside.md', 'x')).rejects.toThrow()
  })
})

/** A fake backend: answers instantly, or fails the way we tell it to. */
class FakeProvider implements AiProvider {
  readonly source = 'pro' as const
  next: 'ok' | 'limit' | 'fail' = 'ok'
  calls: AiRequest[] = []
  async health() {
    return { installed: true, loggedIn: true, plan: 'pro' }
  }
  async run(req: AiRequest): Promise<AiResult> {
    this.calls.push(req)
    if (this.next === 'limit') throw new AiError('limit', 'Limit reached.', Date.now() + 60_000)
    if (this.next === 'fail') throw new AiError('failed', 'Broken.')
    req.onProgress?.({ type: 'text', delta: 'hi' })
    return { text: 'hi', model: 'claude-haiku-5-5', inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 100, costUsd: 0, apiEquivalentUsd: 0.001 }
  }
}

describe('AiService and the background queue', () => {
  let dir: string
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'milky-svc-'))
  })
  afterAll(() => rm(dir, { recursive: true, force: true }))

  it('logs every call, pauses on a limit, and keeps the queue waiting', async () => {
    const db = openAppDb(join(dir, 'app.db'))
    const settings = new SettingsStore(join(dir, 'settings.json'))
    const fake = new FakeProvider()
    let usageEvents = 0
    const ai = new AiService(db, settings, { pro: fake }, { status: () => undefined, usage: () => usageEvents++ })

    await ai.run({ feature: 'chat', tier: 'chat', system: 's', prompt: 'p' })
    let summary = ai.usage.summary('pro')
    expect(summary.today).toMatchObject({ requests: 1, costUsd: 0, tokens: 115 })
    expect(summary.byFeatureToday).toEqual([{ feature: 'chat', requests: 1, tokens: 115 }])
    expect(usageEvents).toBe(1)

    // The queue works through tasks one at a time.
    const done: string[] = []
    const queue = new BackgroundQueue(db, ai, settings, async (id) => {
      await ai.run({ feature: 'tagging', tier: 'background', system: 's', prompt: id })
      done.push(id)
    }, () => undefined)
    queue.add('a.md', 'tag')
    await new Promise((r) => setTimeout(r, 50))
    expect(done).toEqual(['a.md'])

    // A limit pauses everything until the reset time.
    fake.next = 'limit'
    await expect(ai.run({ feature: 'chat', tier: 'chat', system: 's', prompt: 'p' })).rejects.toMatchObject({ kind: 'limit' })
    fake.next = 'ok'
    await expect(ai.run({ feature: 'chat', tier: 'chat', system: 's', prompt: 'p' })).rejects.toMatchObject({ kind: 'limit' })
    expect(fake.calls).toHaveLength(3) // the last one never reached the backend
    queue.add('b.md', 'tag')
    await new Promise((r) => setTimeout(r, 50))
    expect(done).toEqual(['a.md'])
    expect((await ai.status()).limitReached?.message).toBe('Limit reached.')
    expect(queue.info().waiting).toBe(1)

    // The pause survives a restart (stored in app.db).
    const again = new AiService(db, settings, { pro: fake }, { status: () => undefined, usage: () => undefined })
    expect(again.activeLimit()).not.toBeNull()
    summary = ai.usage.summary('pro')
    expect(summary.today.requests).toBe(2) // failed calls are logged but don't count as requests
    expect(summary.recent[0].ok).toBe(false)
    db.close() // Windows can't delete the folder afterwards while the database file is still open
  })

  it('respects the pause switch', async () => {
    const db = openAppDb(':memory:')
    const settings = new SettingsStore(join(dir, 'settings2.json'))
    settings.update({ backgroundPaused: true })
    const ai = new AiService(db, settings, { pro: new FakeProvider() }, { status: () => undefined, usage: () => undefined })
    const done: string[] = []
    const queue = new BackgroundQueue(db, ai, settings, async (id) => void done.push(id), () => undefined)
    queue.add('x.md', 'tag')
    await new Promise((r) => setTimeout(r, 30))
    expect(done).toEqual([])
    settings.update({ backgroundPaused: false })
    await new Promise((r) => setTimeout(r, 30))
    expect(done).toEqual(['x.md'])
  })
})

describe('periods', () => {
  it('weeks start on Monday', () => {
    const p = periodStarts(new Date(2026, 10, 29, 15)) // Sunday 29 Nov 2026
    expect(new Date(p.week).getDate()).toBe(23)
    expect(new Date(p.month).getDate()).toBe(1)
  })
})
