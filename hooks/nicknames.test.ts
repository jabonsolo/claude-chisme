import { expect, test } from 'claude-code/testing'

import { NICKNAMES, nicknameOf, subagentHead } from './nicknames'

test('subagentHead rewrites only Agent heads', () => {
  expect(subagentHead('Agent "x"', 'Don Chuy')).toBe('Don Chuy · x')
  expect(subagentHead('Background command "x"', 'Don Chuy')).toBeNull()
  expect(subagentHead('Agent ""', 'Don Chuy')).toBe('Don Chuy')
})

test('a nickname is stable, gender-matched, and every one is reachable', () => {
  expect(nicknameOf('toolu_01WRSiT2pSFngf4RZB7TFWSE')).toBe(nicknameOf('toolu_01WRSiT2pSFngf4RZB7TFWSE'))
  expect(NICKNAMES).toHaveLength(180)
  expect(new Set(NICKNAMES).size).toBe(180)
  expect(NICKNAMES[0]).toBe('Tía Lupe')
  expect(NICKNAMES[89]).toBe('Seño Cata')
  expect(NICKNAMES[90]).toBe('Tío Beto')
  expect(NICKNAMES[179]).toBe('Profe Tito')
  expect(NICKNAMES).toContain('Comadre Lupe')
  expect(NICKNAMES).toContain('Don Chuy')
  expect(NICKNAMES).not.toContain('Don Lupe')
  expect(NICKNAMES).not.toContain('Tía Beto')
  const seen = new Set(Array.from({ length: 5000 }, (_, i) => nicknameOf(`toolu_${i}`)))
  expect(seen.size).toBe(180)
  expect(NICKNAMES).toContain(nicknameOf(''))
})
