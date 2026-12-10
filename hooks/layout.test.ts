import { expect, test } from 'claude-code/testing'

import { borderLabel, bubbleWidth, chatColumns } from './layout'

test('bubbles hug short text and cap long text', () => {
  expect(bubbleWidth('hi', 'You', 100, 0.7)).toBe(12)
  expect(bubbleWidth('x'.repeat(500), 'You', 100, 0.7)).toBe(68)
  expect(bubbleWidth('x'.repeat(500), 'You', undefined, 0.7)).toBe(54)
})

test('the border label fits between the corners at every width', () => {
  expect(borderLabel('✻', 'Claude', 30)).toBe('✻ Claude ')
  // corners and one dash stay free: label text is at most width - 4
  expect(borderLabel('✻', 'Claude', 12)).toBe('✻ Claude ')
  expect(borderLabel('✻', 'Claude', 11)).toBe('✻ Clau… ')
  for (let width = 0; width <= 40; width += 1) {
    const label = borderLabel('◆', 'elves-review:bug', width)

    expect(label.length + 2).toBeLessThanOrEqual(Math.max(width - 1, 2))
  }
})

test('a long border label is cut with an ellipsis', () => {
  expect(borderLabel('◆', 'elves-review:synthesizer', 16)).toBe('◆ elves-rev… ')
})

test('a bubble too narrow for a label draws none', () => {
  expect(borderLabel('✻', 'Claude', 5)).toBe('')
  expect(borderLabel('✻', 'Claude', 0)).toBe('')
})

test('bubbles are wide enough for their label in the border', () => {
  expect(bubbleWidth('hi', 'elves-review:bug', 100, 0.7)).toBe(22)
  expect(borderLabel('◆', 'elves-review:bug', 22)).toBe('◆ elves-review:bug ')
})

test('the chat width is capped only when maxWidth is set', () => {
  expect(chatColumns(250, 0)).toBe(250)
  expect(chatColumns(250, 120)).toBe(120)
  expect(chatColumns(100, 120)).toBe(100)
  expect(chatColumns(undefined, 0)).toBe(80)
})
