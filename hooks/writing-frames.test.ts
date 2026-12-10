import { expect, test } from 'claude-code/testing'

import { mergeRuns, nextWriting, writingFrame } from './writing-frames'
import type { WritingDesign } from './writing-frames'

test('typing designs draw their frames', () => {
  const at = (design: WritingDesign, tick: number, chars = 0) =>
    writingFrame({ design, tick, chars, columns: 30 }).map(line => line.map(run => run.text).join(''))

  expect(at('dots', 0)).toEqual(['● • •   0s'])
  expect(at('dots', 7)).toEqual(['• • ●   0s'])
  expect(at('dots', 9)).toEqual(['• • •   1s'])
  expect(at('shimmer', 4)[0]).toMatch(/^Claude is writing/)
  expect(at('quill', 0, 0)[0]).toMatch(/^✎ ▸▱{15}  0 chars · 0s$/)
  expect(at('quill', 1, 600)[0]).toMatch(/^✐ ▰{10}▹▱{5}  600 chars · 0s$/)
  expect(at('quill', 1, 5000)[0]).toMatch(/^✐ ▰{16}  5\.0k chars/)
  expect(at('ghost', 0, 0)).toHaveLength(1)
  expect(at('ghost', 0, 170)).toHaveLength(3)
  expect(at('ghost', 0, 10_000)).toHaveLength(6)
  expect(nextWriting('plain')).toBe('dots')
  expect(mergeRuns([{ text: 'a', tone: 'dim' }, { text: 'b', tone: 'dim' }, { text: 'c', tone: 'bright' }])).toEqual([
    { text: 'ab', tone: 'dim' },
    { text: 'c', tone: 'bright' },
  ])
})
