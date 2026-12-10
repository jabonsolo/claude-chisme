import { expect, test } from 'claude-code/testing'

import { groupSummary, toolSummary } from './summary'

test('group summaries count calls by tool in order', () => {
  expect(groupSummary(['Bash', 'Read', 'Bash'])).toBe('Bash ×2 · Read')
  expect(groupSummary([])).toBe('')
})

test('a tool summary is one trimmed line', () => {
  expect(toolSummary({ command: 'a\n  b' }, 40)).toBe('a b')
  expect(toolSummary({ file_path: 'x'.repeat(20) }, 5)).toBe('xxxx…')
  expect(toolSummary({ other: 1 }, 40)).toBe('')
  expect(toolSummary(null, 40)).toBe('')
})
