import { expect, test } from 'claude-code/testing'

import { addAgent, isAgentHead, nameFor, roleOf, subagentHead } from './nicknames'

test('subagentHead rewrites only Agent heads', () => {
  expect(subagentHead('Agent "x"', 'The Snoop')).toBe('The Snoop · x')
  expect(subagentHead('Background command "x"', 'The Snoop')).toBeNull()
  expect(subagentHead('Agent ""', 'The Snoop')).toBe('The Snoop')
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

test('isAgentHead matches only Agent heads', () => {
  expect(isAgentHead('Agent "Map the repo"')).toBe(true)
  expect(isAgentHead('Background command "npm test"')).toBe(false)
})
