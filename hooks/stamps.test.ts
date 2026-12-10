import { expect, test } from 'claude-code/testing'

import { addStamp, isStamped, stampLabel } from './stamps'

test('stamps keep the newest turns and match a footer by length', () => {
  const kept = addStamp(addStamp(addStamp({}, 'a', 1, 10), 'b', 2, 20), 'c', 3, 30_000, 2)

  expect(Object.keys(kept)).toEqual(['b', 'c'])
  expect(isStamped(kept, 31_500)).toBe(true)
  expect(isStamped(kept, 40_000)).toBe(false)
  expect(stampLabel([new Date(2026, 0, 1, 9, 5).getTime(), 65_000])).toBe('9:05 AM · 1m 5s')
})
