import { expect, test } from 'claude-code/testing'

import { foldText, formatClock, formatDuration } from './format'
import { readSettings } from './settings'

test('times and durations read as Claude Code writes them', () => {
  const morning = new Date(2026, 11, 2, 10, 5).getTime()
  const midnight = new Date(2026, 11, 2, 0, 0).getTime()
  const afternoon = new Date(2026, 11, 2, 13, 30).getTime()

  expect(formatClock(morning)).toBe('10:05 AM')
  expect(formatClock(midnight)).toBe('12:00 AM')
  expect(formatClock(afternoon)).toBe('1:30 PM')
  expect(formatDuration(2000)).toBe('2s')
  expect(formatDuration(64_000)).toBe('1m 4s')
  expect(formatDuration(3_720_000)).toBe('1h 2m')
})

test('a long message folds after the set number of lines', () => {
  const text = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join('\n')

  expect(foldText(text, 15)).toEqual({
    text: Array.from({ length: 15 }, (_, i) => `line ${i + 1}`).join('\n'),
    hiddenLines: 5,
  })
  expect(foldText(text, 0)).toEqual({ text, hiddenLines: 0 })
  expect(foldText('short', 15)).toEqual({ text: 'short', hiddenLines: 0 })
  expect(readSettings({ foldLines: 0 }).foldLines).toBe(0)
  expect(readSettings({}).foldLines).toBe(15)
})
