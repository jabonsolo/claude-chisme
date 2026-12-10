import { expect, test } from 'claude-code/testing'

import {
  addHandback,
  addOwnPrompt,
  handbackReport,
  isHandbackText,
  isOwnPrompt,
  originView,
  promptKey,
  viaLabel,
} from './origins'
import { HANDBACK_TEXT } from './test-kit'

test('a hand-back report is read from its framing, and matched with whitespace collapsed', () => {
  expect(handbackReport(HANDBACK_TEXT)).toBe('Verdict: approve. Two nits, both optional.')
  expect(handbackReport('Another Claude session sent a message: the deploy finished.')).toBeNull()

  const held = addHandback([], 'Verdict: approve. Two nits, both optional.')
  expect(isHandbackText(held, 'Verdict: approve.\nTwo nits, both optional.\n')).toBe(true)
  expect(isHandbackText(held, 'Verdict: approve.')).toBe(false)
  expect(addHandback(Array.from({ length: 50 }, (_, i) => `r${i}`), 'new')).toHaveLength(50)
})

test('your prompts are kept as keys, matched with whitespace collapsed', () => {
  const held = addOwnPrompt(addOwnPrompt([], 'fix the\n CI job'), 'ship it')

  expect(promptKey('fix the CI job')).toMatch(/^[0-9a-f]{8}$/)
  expect(isOwnPrompt(held, ' fix the CI   job ')).toBe(true)
  expect(isOwnPrompt(held, 'teammate idle')).toBe(false)
  expect(addOwnPrompt(held, 'fix the CI job')).toEqual([promptKey('ship it'), promptKey('fix the CI job')])
  expect(Array.from({ length: 400 }, (_, n) => `p${n}`).reduce(addOwnPrompt, [] as string[])).toHaveLength(300)
})

test('each message source finds its place', () => {
  expect(originView({ kind: 'composer' }, undefined)).toEqual({ place: 'own', via: null })
  expect(originView({ kind: 'bridge' }, undefined)).toEqual({ place: 'own', via: 'remote' })
  expect(originView({ kind: 'slack-ping' }, undefined)).toEqual({ place: 'own', via: 'Slack' })
  expect(originView({ kind: 'plugin', name: 'notes', asUser: true }, undefined)).toEqual({ place: 'own', via: 'notes' })
  expect(originView({ kind: 'plugin', name: 'notes' }, undefined)).toEqual({ place: 'other', name: 'notes', via: 'plugin' })
  expect(originView({ kind: 'scheduled-trigger' }, undefined)).toEqual({ place: 'notice', prefix: '↻ scheduled' })
  expect(originView({ kind: 'channel', server: 'slack' }, { name: 'Dana' })).toEqual({ place: 'other', name: 'Dana', via: 'slack' })
  expect(originView({ kind: 'channel', server: 'slack' }, undefined)).toEqual({ place: 'other', name: 'slack', via: null })
  expect(originView({ kind: 'coordinator' }, undefined)).toEqual({ place: 'other', name: 'coordinator', via: null })
  expect(originView({ kind: 'peer-send-message' }, { name: 'api-work' })).toEqual({ place: 'other', name: 'api-work', via: 'session' })
  expect(originView({ kind: 'peer' }, { name: 'general-purpose' }, true)).toEqual({ place: 'hidden' })
  expect(originView({ kind: 'peer' }, { name: 'api-work' })).toEqual({ place: 'other', name: 'api-work', via: 'session' })
  expect(originView({ kind: 'peer' }, undefined)).toEqual({ place: 'other', name: 'session', via: null })
  expect(originView({ kind: 'unclassified' }, undefined)).toEqual({ place: 'engine' })
  expect(viaLabel('You', 'remote')).toBe('You · remote')
})
