import { expect, test } from 'claude-code/testing'

import { NICKNAMES, addAgent, nameFor, nicknameOf, roleOf, subagentHead } from './nicknames'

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

test('each agent type has its role, others are The Rando', () => {
  expect(roleOf('general-purpose')).toBe('The Dude')
  expect(roleOf('Explore')).toBe('The Snoop')
  expect(roleOf('code-reviewer')).toBe('The Nitpicker')
  expect(roleOf('web-fetch')).toBe('The Newsie')
  expect(roleOf('claude-code-guide')).toBe('The Smartass')
  expect(roleOf('Plan')).toBe('The Brains')
  expect(roleOf('ci-log-triager')).toBe('The Snitch')
  expect(roleOf('elves-review:bug')).toBe('The Rando')
  expect(roleOf(undefined)).toBe('The Rando')
})

test('agents of one role are numbered in order, once', () => {
  let given = addAgent({}, 'a', 'Explore')
  given = addAgent(given, 'b', 'Plan')
  given = addAgent(given, 'c', 'Explore')
  given = addAgent(given, 'a', 'Explore')
  expect(given).toEqual({ a: 'The Snoop', b: 'The Brains', c: 'The Snoop 2' })
  expect(nameFor('Explore', given)).toBe('The Snoop 3')
})

test('unknown types share The Rando numbering; a named teammate keeps its name', () => {
  let given = addAgent({}, 'a', 'elves-review:bug')
  given = addAgent(given, 'b', undefined)
  given = addAgent(given, 'c', 'Explore', 'researcher')
  expect(given).toEqual({ a: 'The Rando', b: 'The Rando 2', c: 'researcher' })
})
