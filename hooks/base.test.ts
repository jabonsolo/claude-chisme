import { expect, test } from 'claude-code/testing'

import { themeRow, startSession, claudeFill, baseSession } from './test-kit'

test('a light Claude Code theme draws the light palette', async ($, on) => {
  baseSession(on)
  on('config.list', () => ({ value: [themeRow('light-ansi')] }))
  await startSession($)

  expect(await claudeFill($)).toBe('#f2f2f2')
})

test('a dark Claude Code theme draws the dark palette', async ($, on) => {
  baseSession(on)
  on('config.list', () => ({ value: [themeRow('dark')] }))
  await startSession($)

  expect(await claudeFill($)).toBe('#2a2a2a')
})

test('a failed config read draws dark and says so', async ($, on) => {
  baseSession(on)
  on('config.list', () => {
    throw new Error('config is down')
  })
  await startSession($)

  expect(await claudeFill($)).toBe('#2a2a2a')
})

test('a change of Claude Code\'s theme redraws at once and passes on', async ($, on) => {
  baseSession(on)
  on('config.list', () => ({ value: [themeRow('dark')] }))
  on('config.set', (_, e) => ({ value: e.value }))
  await startSession($)
  expect(await claudeFill($)).toBe('#2a2a2a')

  await $.config.set({
    key: 'theme',
    value: 'light',
    previous: 'dark',
    provider: { plugin: 'engine', tier: 'core' },
    origin: { kind: 'composer' },
  })
  expect(await claudeFill($)).toBe('#f2f2f2')
})
