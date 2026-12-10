import { expect, test } from 'claude-code/testing'

import { measureText, splitSegments } from './segments'
import { TABLE_REPLY } from './test-kit'

test('a reply splits into markdown and fenced code', () => {
  const text = 'Look:\n\n```TS\nconst a = 1\nconst b = 2\n```\nDone.'

  expect(splitSegments(text)).toEqual([
    { kind: 'markdown', text: 'Look:\n' },
    { kind: 'code', language: 'ts', source: 'const a = 1\nconst b = 2' },
    { kind: 'markdown', text: 'Done.' },
  ])
})

test('a fence keeps shorter or other fences inside it', () => {
  const text = '````md\n```js\nx\n```\n````'

  expect(splitSegments(text)).toEqual([
    { kind: 'code', language: 'md', source: '```js\nx\n```' },
  ])
})

test('an unclosed fence runs to the end, a bare fence has no language', () => {
  expect(splitSegments('~~~\nplain\nmore')).toEqual([
    { kind: 'code', language: '', source: 'plain\nmore' },
  ])
})

test('code lines are measured with room for the gutter', () => {
  const measured = measureText(splitSegments('```\nab\n```'))

  expect(measured).toBe(`${' '.repeat(6)}ab`)
})

test('a table becomes its own segment, cells as plain text', () => {
  const segments = splitSegments(TABLE_REPLY)

  expect(segments.map(segment => segment.kind)).toEqual(['markdown', 'table', 'markdown'])
  expect(segments[1]).toEqual({
    kind: 'table',
    table: {
      header: ['Tool', 'Purpose', 'Notes'],
      align: ['left', 'center', 'right'],
      rows: [
        ['Hammer', 'Drives nails into wood and other materials', 'Pick the weight'],
        ['Level', 'Checks a surface', 'Digital ones read angles'],
      ],
    },
  })
  expect(splitSegments('a | b\nno delimiter')).toEqual([{ kind: 'markdown', text: 'a | b\nno delimiter' }])
})
