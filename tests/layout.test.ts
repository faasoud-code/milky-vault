import { describe, expect, it } from 'vitest'
import type { NoteMeta } from '../src/shared/types'
import { layoutGalaxy, radiusForIndex } from '../src/renderer/src/galaxy/layout'
import { theme } from '../src/renderer/src/theme/theme'

const params = { ...theme.galaxy }
const note = (id: string, subject: string, created: number): NoteMeta => ({
  id, title: id, subject, tags: [], links: [], created, modified: created, words: 100
})

describe('galaxy layout', () => {
  const notes = [note('m/a.md', 'math', 1), note('m/b.md', 'math', 2), note('h/c.md', 'history', 3)]
  const subjects = [
    { id: 'history', name: 'History', noteCount: 1 },
    { id: 'math', name: 'Math', noteCount: 2 }
  ]
  it('places every note once, the same way every time', () => {
    const a = layoutGalaxy(notes, subjects, params)
    const b = layoutGalaxy([...notes].reverse(), subjects, params)
    expect(a.stars).toHaveLength(3)
    expect(a.stars.find((s) => s.id === 'm/b.md')).toEqual(b.stars.find((s) => s.id === 'm/b.md'))
  })
  it('keeps old stars in place when a newer note is added', () => {
    const before = layoutGalaxy(notes, subjects, params).stars.find((s) => s.id === 'm/a.md')
    const after = layoutGalaxy([...notes, note('m/z.md', 'math', 9)], subjects, params).stars.find((s) => s.id === 'm/a.md')
    expect(after).toEqual(before)
  })
  it('grows outward', () => {
    expect(radiusForIndex(100, params)).toBeGreaterThan(radiusForIndex(10, params))
    const big = Array.from({ length: 500 }, (_, i) => note(`m/${i}.md`, 'math', i))
    expect(layoutGalaxy(big, [subjects[1]], params).radius).toBeGreaterThan(layoutGalaxy(notes, subjects, params).radius)
  })
})
