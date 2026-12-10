import { expect, test } from 'claude-code/testing'

import { diagramArt, diagramColours } from './diagrams'
import { measureText, splitSegments } from './segments'
import { readSettings } from './settings'
import { FLOW } from './test-kit'
import { resolveLook } from './themes'

test('a Mermaid source draws as art when it fits, else null', () => {
  const art = diagramArt(FLOW, 80)

  expect(art).not.toBeNull()
  expect(art?.plain.join('\n')).toMatch(/Lint/)
  expect(art?.plain.join('\n')).toMatch(/Test/)
  expect(art?.width).toBeLessThanOrEqual(80)
  expect(diagramArt(FLOW, 5)).toBeNull()
  expect(diagramArt('not a diagram', 80)).toBeNull()
  expect(diagramArt('', 80)).toBeNull()
})

test('a Mermaid source is laid out once for every ask', () => {
  expect(diagramArt(FLOW, 80)).toBe(diagramArt(FLOW, 200))
})

test('a Mermaid block measures as its art and padding, in columns', () => {
  // Wide characters: the label row is fewer code units than columns.
  const wide = 'graph LR\nA[日本語の手順] --> B[テスト]'
  const art = diagramArt(wide, Number.POSITIVE_INFINITY)
  const measured = measureText(splitSegments(`\`\`\`mermaid\n${wide}\n\`\`\``)).split('\n')

  expect(measured).toHaveLength(art?.plain.length ?? -1)
  expect(measured.every(line => line.length === (art?.width ?? 0) + 2)).toBe(true)
})

test('diagram colours follow the theme on both bases', () => {
  const settings = readSettings({})

  for (const base of ['dark', 'light'] as const) {
    const look = resolveLook('neon', settings, undefined, base)
    const colours = diagramColours(look)

    expect(colours.border).toBe(look.claude.color)
    expect(colours.edge).toBe(look.noticeColor)
    expect(colours.text).toBeUndefined()
  }
})
