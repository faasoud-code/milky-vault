import { describe, expect, it } from 'vitest'
import { LinkResolver } from '../src/main/vault/links'
import {
  extractInlineTags,
  extractLinks,
  parseNote,
  rewriteRelativeImages,
  stripTitleHeading,
  subjectDisplayName,
  subjectFromId,
  wikilinksToMarkdown
} from '../src/main/vault/markdown'

describe('subjects', () => {
  it('uses the first two folder levels', () => {
    expect(subjectFromId('school/math/chapter-1/limits.md')).toBe('school/math')
    expect(subjectFromId('investments/AAPL.md')).toBe('investments')
    expect(subjectFromId('welcome.md')).toBe('general')
  })
  it('makes friendly names', () => {
    expect(subjectDisplayName('school/us-history')).toBe('Us History')
    expect(subjectDisplayName('investments')).toBe('Investments')
  })
})

describe('parseNote', () => {
  it('reads frontmatter, title, tags and links', () => {
    const raw = `---\ntitle: The French Revolution\ntags: [france, history]\ncreated: 2026-01-05\n---\n# Heading\nSee [[Napoleon|the emperor]] and [old](../old/notes.md). #exam\n\`\`\`\n[[NotALink]] #nottag\n\`\`\``
    const n = parseNote('school/history/french-revolution.md', raw)
    expect(n.title).toBe('The French Revolution')
    expect(n.subject).toBe('school/history')
    expect(n.tags).toEqual(['france', 'history', 'exam'])
    expect(n.rawLinks).toEqual(['Napoleon', '../old/notes.md'])
    expect(n.created).toBe(new Date('2026-01-05').getTime())
  })
  it('falls back to heading, then file name', () => {
    expect(parseNote('a/b/x.md', '# My heading\ntext').title).toBe('My heading')
    expect(parseNote('a/b/derivatives.md', 'just text').title).toBe('derivatives')
  })
  it('survives broken frontmatter', () => {
    const n = parseNote('x.md', '---\ntitle: [oops\n---\nbody')
    expect(n.title).toBeTruthy()
  })
  it('ignores web links and headings', () => {
    expect(extractLinks('[x](https://example.com/a.md) [[Real]]')).toEqual(['Real'])
    expect(extractInlineTags('## Heading\nreal #tag and a#b')).toEqual(['tag'])
  })
})

describe('links', () => {
  const resolver = new LinkResolver([
    'school/math/limits.md',
    'school/math/derivatives.md',
    'school/physics/limits.md',
    'investments/AAPL.md'
  ])
  it('resolves by name, preferring the same folder', () => {
    expect(resolver.resolve('Derivatives', 'school/math/limits.md')).toBe('school/math/derivatives.md')
    expect(resolver.resolve('limits', 'school/physics/x.md')).toBe('school/physics/limits.md')
    expect(resolver.resolve('aapl', 'welcome.md')).toBe('investments/AAPL.md')
  })
  it('resolves paths', () => {
    expect(resolver.resolve('../physics/limits.md', 'school/math/derivatives.md')).toBe('school/physics/limits.md')
    expect(resolver.resolve('school/math/limits', 'x.md')).toBe('school/math/limits.md')
    expect(resolver.resolve('math/limits', 'x.md')).toBe('school/math/limits.md')
    expect(resolver.resolve('Nope', 'x.md')).toBeUndefined()
  })
  it('turns wikilinks into panel links', () => {
    const links = {
      resolve: (t: string) => resolver.resolve(t, 'school/math/limits.md'),
      notePrefix: '#note=',
      filePrefix: '#file=',
      imagePrefix: 'vault://file/'
    }
    const out = wikilinksToMarkdown('A [[Derivatives|derivs]] and [[Missing]].', links)
    expect(out).toBe('A [derivs](#note=school%2Fmath%2Fderivatives.md) and *Missing*.')
    expect(wikilinksToMarkdown('![[files/my photo.png]] [[files/lecture.pdf]] ![[x.jpg]]', links)).toBe(
      '![my photo.png](vault://file/files/my%20photo.png) [lecture.pdf](#file=files/lecture.pdf) ![x.jpg](vault://file/files/x.jpg)'
    )
  })
  it('points relative images at the vault', () => {
    expect(rewriteRelativeImages('![a](../../files/a.png) ![b](https://x.com/b.png)', 'school/math/n.md', 'vault://file/')).toBe(
      '![a](vault://file/files/a.png) ![b](https://x.com/b.png)'
    )
  })
  it('strips a repeated title heading', () => {
    expect(stripTitleHeading('# Hello\nbody', 'Hello')).toBe('body')
    expect(stripTitleHeading('# Other\nbody', 'Hello')).toBe('# Other\nbody')
  })
})
