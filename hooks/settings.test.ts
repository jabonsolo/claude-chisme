import { expect, test } from 'claude-code/testing'

import { DEFAULTS, readSettings } from './settings'

test('settings fall back to defaults for unset or invalid values', () => {
  expect(readSettings({})).toEqual(DEFAULTS)

  const custom = readSettings({
    userSide: 'left',
    maxWidth: 10,
    userFill: ' #000000 ',
    claudeColor: '',
  })
  expect(custom.userSide).toBe('left')
  expect(custom.maxWidth).toBe(40)
  expect(custom.user.fill).toBe('#000000')
  expect(custom.claude.color).toBe(DEFAULTS.claude.color)
  expect(readSettings({ maxWidth: -5 }).maxWidth).toBe(0)
})

test('agent nicknames are on unless set to off', () => {
  expect(readSettings({}).agentNicknames).toBe(true)
  expect(readSettings({ agentNicknames: 'on' }).agentNicknames).toBe(true)
  expect(readSettings({ agentNicknames: 'off' }).agentNicknames).toBe(false)
})

test('charro settings: defaults, choices and typos', () => {
  expect(readSettings({})).toMatchObject({ sombrero: 'bordado', bigote: 'zapata' })
  expect(readSettings({ sombrero: 'ancho', bigote: 'caído' })).toMatchObject({ sombrero: 'ancho', bigote: 'caído' })
  expect(readSettings({ sombrero: 'ninguno', bigote: 'ninguno' })).toMatchObject({ sombrero: 'ninguno', bigote: 'ninguno' })
  expect(readSettings({ sombrero: 'big', bigote: 42 })).toMatchObject({ sombrero: 'bordado', bigote: 'zapata' })
})
