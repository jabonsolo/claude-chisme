import { expect, test } from 'claude-code/testing'

import { DEFAULTS, readSettings } from './settings'
import { claudeFill, contrast } from './test-kit'
import { THEME_NAMES, baseOfTheme, resolveBase, resolveLook, themeStyle } from './themes'

test('every theme fills every colour and keeps the /config layout', () => {
  const settings = readSettings({ maxWidth: 90, userSide: 'left' })

  for (const name of THEME_NAMES) {
    const look = resolveLook(name, settings)

    expect(look.theme).toBe(name)
    expect(look.maxWidth).toBe(90)
    expect(look.userSide).toBe('left')
    for (const color of [look.user.color, look.claude.color, look.agent.color, look.warnColor, look.toolColor]) {
      expect(color).toBeTruthy()
    }
    expect(look.labels.claude).toBeTruthy()
  }
})

test('classic is /config\'s colours; an unknown name falls back to it', () => {
  const settings = readSettings({ userFill: '#000001' })

  expect(resolveLook('classic', settings).user.fill).toBe('#000001')
  expect(resolveLook('nope', settings).theme).toBe('classic')
  expect(resolveLook('nope', settings).claude).toEqual(DEFAULTS.claude)
})

test('a chosen style wins over the theme\'s own; auto follows the theme', () => {
  const settings = readSettings({})

  expect(themeStyle('irc')).toBe('log')
  expect(resolveLook('irc', settings).style).toBe('log')
  expect(resolveLook('irc', settings, 'pill').style).toBe('pill')
  expect(resolveLook('irc', settings, 'auto').style).toBe('log')
  expect(resolveLook('classic', settings).style).toBe('card')
})

test('a theme named light... is a light base, anything else dark', () => {
  expect(baseOfTheme('light')).toBe('light')
  expect(baseOfTheme('light-ansi')).toBe('light')
  expect(baseOfTheme('light-daltonized')).toBe('light')
  expect(baseOfTheme('dark')).toBe('dark')
  expect(baseOfTheme('dark-ansi')).toBe('dark')
  expect(baseOfTheme(undefined)).toBe('dark')
  expect(baseOfTheme(true)).toBe('dark')
})

test('a chosen base beats auto, auto follows what was detected', () => {
  expect(resolveBase('auto', 'light')).toBe('light')
  expect(resolveBase('auto', 'dark')).toBe('dark')
  expect(resolveBase('dark', 'light')).toBe('dark')
  expect(resolveBase('light', 'dark')).toBe('light')
})

test('/config colours win over classic in both bases', () => {
  const settings = readSettings({ claudeFill: '#123456' })

  expect(resolveLook('classic', settings, 'auto', 'dark').claude.fill).toBe('#123456')
  expect(resolveLook('classic', settings, 'auto', 'light').claude.fill).toBe('#123456')
  expect(resolveLook('classic', settings, 'auto', 'light').user.fill).not.toBe(DEFAULTS.user.fill)
  expect(resolveLook('classic', settings, 'auto', 'dark').user.fill).toBe(DEFAULTS.user.fill)
})

test('the base changes colours only, not glyphs, labels or borders', () => {
  const settings = readSettings({})

  for (const name of THEME_NAMES) {
    const dark = resolveLook(name, settings, 'auto', 'dark')
    const light = resolveLook(name, settings, 'auto', 'light')

    expect(light.base).toBe('light')
    expect(light.labels).toEqual(dark.labels)
    expect(light.border).toBe(dark.border)
    expect(light.style).toBe(dark.style)
    expect(light.spinner).toEqual(dark.spinner)
    expect(light.user.avatar).toBe(dark.user.avatar)
    expect(light.agent.avatar).toBe(dark.agent.avatar)
  }
})

const isHex = (color: string | undefined): color is string => /^#[0-9a-f]{6}$/i.test(color ?? '')

// The terminal background and the text colour Claude Code draws on it.
const TERMINAL = { dark: { background: '#1e1e1e', text: '#ffffff' }, light: { background: '#ffffff', text: '#000000' } } as const

test('contrast: every theme, dark and light, reads on its own fills and the terminal', () => {
  const settings = readSettings({})
  const misses: string[] = []

  for (const name of THEME_NAMES) {
    for (const base of ['dark', 'light'] as const) {
      const look = resolveLook(name, settings, 'auto', base)
      const { background, text } = TERMINAL[base]
      const fits = (label: string, ratio: number, least: number) => {
        if (ratio < least) {
          misses.push(`${name}/${base}: ${label} is ${ratio.toFixed(2)}, needs ${least}`)
        }
      }

      for (const speaker of [look.user, look.claude, look.agent]) {
        // Names and avatars are text on the fill, or on the terminal where a style has none; the border and bar need 3.
        if (isHex(speaker.fill)) {
          fits(`${speaker.avatar} body text on its fill`, contrast(text, speaker.fill), 4.5)
          if (isHex(speaker.color)) {
            fits(`${speaker.avatar} name on its fill`, contrast(speaker.color, speaker.fill), 4.5)
          }
        }
        if (isHex(speaker.color)) {
          fits(`${speaker.avatar} border on the terminal`, contrast(speaker.color, background), 3)
          if (look.style === 'bar' || look.style === 'log' || !isHex(speaker.fill)) {
            fits(`${speaker.avatar} name on the terminal`, contrast(speaker.color, background), 4.5)
          }
        }
      }

      fits('body text on code', contrast(text, look.codeBackground), 4.5)
      fits('warning on the terminal', contrast(look.warnColor, background), 4.5)
      fits('added line on the terminal', contrast(look.diffAdded, background), 4.5)
      fits('removed line on the terminal', contrast(look.diffRemoved, background), 4.5)
      fits('notice bar on the terminal', contrast(look.noticeColor, background), 3)
      fits('tool bar on the terminal', contrast(look.toolColor, background), 3)
      fits('notice text on its fill', contrast(text, look.noticeFill), 4.5)
      fits('notice bar on its fill', contrast(look.noticeColor, look.noticeFill), 3)
      fits('tool bar on its fill', contrast(look.toolColor, look.noticeFill), 3)
    }
  }
  expect(misses).toEqual([])
})

test('the notice fill is its own surface', () => {
  const settings = readSettings({})

  for (const name of THEME_NAMES) {
    for (const base of ['dark', 'light'] as const) {
      const look = resolveLook(name, settings, 'auto', base)
      const label = `${name}/${base}`

      expect(isHex(look.noticeFill), label).toBe(true)
      expect(look.noticeFill, label).toMatch(/^#[0-9a-f]{6}$/)
      for (const other of [look.user.fill, look.claude.fill, look.agent.fill, look.codeBackground]) {
        expect(look.noticeFill, label).not.toBe(other)
      }
    }
  }
})
