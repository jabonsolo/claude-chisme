import { expect, mock, test } from 'claude-code/testing'

import { BIGOTES, SOMBREROS } from './charro'
import { baseList, outfitList, parseChat, pickBase, pickOutfit, pickStyle, pickTheme, styleList, themeList } from './register'
import { USER, WELCOME, engineDraws, runChat, themeRow, startSession, claudeFill, baseSession } from './test-kit'
import { STYLE_NAMES, THEME_NAMES, isTheme, nextTheme, randomTheme } from './themes'

test('/chisme parses toggles, theme lists and theme picks', () => {
  expect(parseChat('')).toEqual({ kind: 'pane' })
  expect(parseChat('toggle')).toEqual({ kind: 'toggle', isOff: null })
  expect(parseChat('help')).toEqual({ kind: 'usage' })
  expect(parseChat(' OFF ')).toEqual({ kind: 'toggle', isOff: true })
  expect(parseChat('theme')).toEqual({ kind: 'themes' })
  expect(parseChat('themes')).toEqual({ kind: 'themes' })
  expect(parseChat('theme Neon')).toEqual({ kind: 'theme', name: 'neon' })
  expect(parseChat('theme neon extra')).toEqual({ kind: 'usage' })
  expect(parseChat('loud')).toEqual({ kind: 'usage' })
})

test('next wraps round, random never repeats, unknown words pick nothing', () => {
  const last = THEME_NAMES[THEME_NAMES.length - 1] ?? ''

  expect(nextTheme(last)).toBe('classic')
  expect(nextTheme('classic')).toBe(THEME_NAMES[1])
  for (const roll of [0, 0.3, 0.6, 0.999]) {
    expect(randomTheme('neon', roll)).not.toBe('neon')
    expect(isTheme(randomTheme('neon', roll))).toBe(true)
  }
  expect(pickTheme('next', 'classic', 0)).toBe(THEME_NAMES[1])
  expect(pickTheme('sakura', 'classic', 0)).toBe('sakura')
  expect(pickTheme('mauve', 'classic', 0)).toBeNull()
  expect(themeList('irc')).toMatch(/\*\*irc\*\* \(current\)/)
})

test('a theme chosen in an earlier session comes back at start', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.store(on, { theme: 'sakura' })
  mock.clock(on, { now: 1_000_000 })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount(USER)
  // sakura brings pill bubbles: the name is the fill's first line.
  expect(await ui.find({ type: 'Text', text: /^❀ You$/ })).toBeTruthy()
  await ui.unmount()
})

test('/chisme parses style lists and picks', () => {
  expect(parseChat('style')).toEqual({ kind: 'styles' })
  expect(parseChat('styles')).toEqual({ kind: 'styles' })
  expect(parseChat('style Pill')).toEqual({ kind: 'style', name: 'pill' })
  expect(pickStyle('bar', 'auto', 0)).toBe('bar')
  expect(pickStyle('auto', 'bar', 0)).toBe('auto')
  expect(pickStyle('next', 'auto', 0)).toBe(STYLE_NAMES[0])
  expect(pickStyle('next', STYLE_NAMES[STYLE_NAMES.length - 1] ?? '', 0)).toBe('auto')
  expect(pickStyle('random', 'pill', 0.5)).not.toBe('pill')
  expect(pickStyle('wobbly', 'auto', 0)).toBeNull()
  expect(styleList('auto', 'irc')).toMatch(/\*\*auto\*\* \(current\): the theme's own, log for irc/)
})

test('a style chosen in an earlier session comes back at start', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.store(on, { style: 'pill' })
  mock.clock(on, { now: 1_000_000 })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount(USER)
  expect(await ui.find({ type: 'Text', text: /^▄+$/ })).toBeTruthy()
  await ui.unmount()
})

test('/chisme base parses and picks', () => {
  expect(parseChat('base')).toEqual({ kind: 'bases' })
  expect(parseChat('base Light')).toEqual({ kind: 'base', name: 'light' })
  expect(parseChat('base light extra')).toEqual({ kind: 'usage' })
  expect(pickBase('auto')).toBe('auto')
  expect(pickBase('dark')).toBe('dark')
  expect(pickBase('light')).toBe('light')
  expect(pickBase('sepia')).toBeNull()
  expect(pickBase('next')).toBeNull()
  expect(baseList('auto', 'light')).toMatch(/\*\*auto\*\* \(current\): follows Claude Code's theme, light now/)
  expect(baseList('dark', 'light')).toMatch(/\*\*dark\*\* \(current\)/)
})

test('a base chosen in an earlier session comes back at start', async ($, on) => {
  baseSession(on, { theme: 'noir', base: 'light' })
  on('config.list', () => ({ value: [themeRow('dark')] }))
  await startSession($)

  expect(await claudeFill($)).toBe('#f2f2f2')
})

test('/chisme sombrero and bigote parse and pick, accents optional', () => {
  expect(parseChat('sombrero')).toEqual({ kind: 'sombreros' })
  expect(parseChat('sombrero Alto')).toEqual({ kind: 'sombrero', name: 'alto' })
  expect(parseChat('bigote')).toEqual({ kind: 'bigotes' })
  expect(parseChat('bigote fino')).toEqual({ kind: 'bigote', name: 'fino' })
  expect(parseChat('bigote fino extra')).toEqual({ kind: 'usage' })
  expect(pickOutfit('clasico', SOMBREROS, 'bordado')).toBe('clásico')
  expect(pickOutfit('caído', BIGOTES, 'zapata')).toBe('caído')
  expect(pickOutfit('next', SOMBREROS, 'ninguno')).toBe('bordado')
  expect(pickOutfit('sarape', SOMBREROS, 'bordado')).toBeNull()
  expect(outfitList('sombrero', SOMBREROS, 'alto')).toMatch(/\*\*alto\*\* \(current\)/)
})

test('a sombrero and bigote chosen in an earlier session come back at start', async ($, on) => {
  baseSession(on, { sombrero: 'ninguno', bigote: 'ninguno' })
  on('config.list', () => ({ value: [themeRow('dark')] }))
  await startSession($)

  const ui = await $.ui.mount(WELCOME)
  expect(await ui.find({ type: 'Text', text: 'engine' })).toBeTruthy()
  await ui.unmount()
})

test('a failed restore at start toasts and the start still settles', async ($, on) => {
  const toasts: (string | undefined)[] = []
  baseSession(on, { theme: 'noir' })
  on('config.list', () => ({ value: [themeRow('dark')] }))
  on('state.set', { plugin: 'chisme', key: 'theme' }, () => ({ deny: 'disk full' }))
  on('ui.toast', (_, e) => {
    toasts.push(e.text)

    return { value: undefined }
  })

  expect(await startSession($)).toEqual({ cwd: '/' })
  expect(toasts).toHaveLength(1)
  expect(toasts[0]).toMatch(/^chisme: could not finish starting \(.*disk full\)/)
})

test('an unchanged base writes nothing at start', async ($, on) => {
  const written: unknown[] = []
  baseSession(on, {})
  on('config.list', () => ({ value: [themeRow('dark')] }))
  on('state.set', { plugin: 'chisme', key: 'detectedBase' }, (_, e, next) => {
    written.push(e.value)

    return next(e)
  })
  await startSession($)

  expect(written).toEqual([])
})

// The kit answers no session.load with a new id (only core does), so a /clear's
// restore is checked live; here, a vetoed swap re-reads nothing.
test('a refused session swap leaves the choices alone', async ($, on) => {
  const stored: Record<string, unknown> = { theme: 'noir' }
  baseSession(on, stored)
  on('config.list', () => ({ value: [themeRow('dark')] }))
  on('session.load', () => ({ skip: 'on hold' }))
  await startSession($)
  stored.theme = 'classic'
  stored.base = 'light'

  expect(await $.session.load({})).toEqual({ skip: 'on hold' })
  expect((await runChat($, 'theme')).text).toMatch(/\*\*noir\*\* \(current\)/)
  expect((await runChat($, 'base')).text).toMatch(/\*\*auto\*\* \(current\)/)
})
