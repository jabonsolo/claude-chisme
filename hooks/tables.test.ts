import { expect, test } from 'claude-code/testing'

import { splitSegments } from './segments'
import { layoutTable } from './tables'
import { TABLE_REPLY } from './test-kit'

test('a table is laid out to fit its width, cells wrapped', () => {
  const [, segment] = splitSegments(TABLE_REPLY)
  const table = segment?.kind === 'table' ? segment.table : { header: [], align: [], rows: [] }
  const lines = layoutTable(table, 40)

  expect(lines.every(line => Array.from(line.text).length <= 40)).toBe(true)
  expect(lines[0]?.text.startsWith('┌')).toBe(true)
  expect(lines.at(-1)?.text.startsWith('└')).toBe(true)
  expect(lines.filter(line => line.isHeader).map(line => line.text.includes('Tool'))).toContain(true)
  expect(lines.map(line => line.text).join('\n')).toContain('materials')
})

test('a table too wide for any column layout draws as a list', () => {
  const [, segment] = splitSegments(TABLE_REPLY)
  const table = segment?.kind === 'table' ? segment.table : { header: [], align: [], rows: [] }
  const lines = layoutTable(table, 14)

  expect(lines[0]).toEqual({ text: 'Hammer', isHeader: true })
  expect(lines[1]?.text.startsWith('• Purpose:')).toBe(true)
  expect(lines.every(line => Array.from(line.text).length <= 14)).toBe(true)
})
