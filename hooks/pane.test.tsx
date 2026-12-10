import { expect, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import { paneAction } from './pane'
import { engineDraws, runChat } from './test-kit'
import { STYLE_NAMES, THEME_NAMES } from './themes'

const PANE = {
  plugin: 'chisme',
  component: 'Pane',
  requestId: 'chisme',
  surface: 'terminal',
  props: {
    title: 'chisme',
    isFocused: true,
    bodyColumns: 44,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

// The surface raises the pane's keys, which a test cannot play: the pane's Buttons share their path.
const paneSetup = (on: Parameters<TestBody>[1]) => {
  engineDraws(on)
  const writes: [string, unknown][] = []
  const closed: string[] = []
  const kept = new Map<string, unknown>()
  on('store.get', (_, e) => ({ value: kept.get(e.key) }))
  on('store.set', (_, e) => {
    writes.push([e.key, e.value])
    kept.set(e.key, e.value)

    return { value: undefined }
  })
  on('command.register', () => ({ value: { command: 'chisme' } }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.close', (_, e) => {
    closed.push(e.id)

    return { value: undefined }
  })

  return { writes, closed }
}

test('the pane lists every choice with auto resolved, and a sample', async ($, on) => {
  paneSetup(on)
  const ui = await $.ui.mount(PANE)

  expect(await ui.find({ type: 'Text', text: /^ classic $/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^ auto \(card\) $/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^ auto \(dark\) $/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^ dots $/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^ on $/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^◉ You $/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^✻ Claude $/ })).toBeTruthy()
  await ui.unmount()
})

test('the pane sample shows the logo, typing, work, a code, table and diagram reply, and a notice', async ($, on) => {
  paneSetup(on)
  const ui = await $.ui.mount(PANE)

  expect(await ui.find({ type: 'Text', text: '▗███▖' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /sample chat/ })).toBeTruthy()
  expect(await ui.find({ type: 'Client' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /✎ \.gitlab-ci\.yml \+2 −1/ })).toBeTruthy()
  expect(await ui.find({ type: 'Code', text: /npm run lint -- --fix/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /passed/ })).toBeTruthy()
  // The Mermaid block fits the pane, so it is drawn as its diagram, not its code.
  const rows = (await ui.findAll({ type: 'Text' })).map(node => node.text)
  expect(rows.some(text => /lint/.test(text) && /▶/.test(text) && /test/.test(text))).toBe(true)
  expect(await ui.find({ type: 'Code', text: /graph LR/ })).toBeFalsy()
  expect((await ui.find({ type: 'Text', text: /Map the CI config/ }))?.text).toBe('◆ The Snoop · Map the CI config finished')
  // Tool rows are hidden by default, so no tool line or subagent bubble.
  expect(await ui.find({ type: 'Text', text: /⚙ Read/ })).toBeFalsy()
  await ui.unmount()
})

test('the pane sample follows a turn\'s order', async ($, on) => {
  paneSetup(on)
  const ui = await $.ui.mount(PANE)
  const texts = (await ui.findAll({ type: 'Text' })).map(node => node.text)
  const at = (pattern: RegExp) => texts.findIndex(text => pattern.test(text))
  const [prompt, work, notice] = [at(/^◉ You $/), at(/✎ \.gitlab-ci\.yml/), at(/Map the CI config finished/)]
  // The logo card also says Claude; after your prompt, the typing bubble's label comes first, then the reply's.
  const labels = texts.flatMap((text, index) => (index > prompt && /^✻ Claude $/.test(text) ? [index] : []))

  expect(labels).toHaveLength(2)
  expect(prompt).toBeGreaterThanOrEqual(0)
  expect(work).toBeGreaterThan(prompt)
  expect(notice).toBeGreaterThan(work)
  expect(labels[0]).toBeGreaterThan(notice)
  expect(labels[1]).toBeGreaterThan(labels[0]!)
  expect(texts[notice]).toBe('◆ The Snoop · Map the CI config finished')
  await ui.unmount()
})

test('compact tool rows add a tool line and a subagent bubble to the sample', { options: { toolRows: 'compact' } }, async ($, on) => {
  paneSetup(on)
  const ui = await $.ui.mount(PANE)

  expect(await ui.find({ type: 'Text', text: /⚙ Read · \.gitlab-ci\.yml/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Map the CI config  ✓ done/ })).toBeTruthy()
  await ui.unmount()
})

test('nicknames off: the sample notice keeps the engine wording', { options: { agentNicknames: 'off' } }, async ($, on) => {
  paneSetup(on)
  const ui = await $.ui.mount(PANE)

  expect((await ui.find({ type: 'Text', text: /Map the CI config/ }))?.text).toBe('◆ Agent "Map the CI config" finished')
  await ui.unmount()
})

test('the plain typing design shows the spinner word, not a bubble', async ($, on) => {
  paneSetup(on)
  await runChat($, 'writing plain')
  const ui = await $.ui.mount(PANE)

  expect(await ui.find({ type: 'Text', text: '✻ writing…' })).toBeTruthy()
  expect(await ui.find({ type: 'Client' })).toBeFalsy()
  await ui.unmount()
})

test('a click moves to Theme and ›, writing the value /chisme theme writes', async ($, on) => {
  const pane = paneSetup(on)
  const ui = await $.ui.mount(PANE)

  const second = THEME_NAMES[1] ?? ''
  await ui.press({ key: 'row-theme' })
  await ui.press({ key: 'next-theme' })
  expect(pane.writes).toEqual([['theme', second]])
  expect(await ui.find({ type: 'Text', text: new RegExp(`^ ${second} $`) })).toBeTruthy()

  // The subcommand writes the same store value.
  await runChat($, 'theme classic')
  await runChat($, `theme ${second}`)
  expect(pane.writes).toEqual([['theme', second], ['theme', 'classic'], ['theme', second]])
  await ui.unmount()
})

test('cycling wraps both ways', async ($, on) => {
  const pane = paneSetup(on)
  const ui = await $.ui.mount(PANE)

  await ui.press({ key: 'prev-theme' })
  expect(pane.writes.at(-1)).toEqual(['theme', THEME_NAMES[THEME_NAMES.length - 1]])
  await ui.press({ key: 'next-theme' })
  expect(pane.writes.at(-1)).toEqual(['theme', THEME_NAMES[0]])
  await ui.press({ key: 'prev-writing' })
  expect(pane.writes.at(-1)).toEqual(['writing', 'plain'])
  await ui.press({ key: 'next-writing' })
  expect(pane.writes.at(-1)).toEqual(['writing', 'dots'])
  await ui.unmount()
})

test('chat on or off, style and base change from the pane', async ($, on) => {
  const pane = paneSetup(on)
  const ui = await $.ui.mount(PANE)

  await ui.press({ key: 'next-power' })
  expect(await ui.find({ type: 'Text', text: /^ off $/ })).toBeTruthy()
  await ui.press({ key: 'next-style' })
  expect(pane.writes.at(-1)).toEqual(['style', STYLE_NAMES[0]])
  await ui.press({ key: 'next-base' })
  expect(pane.writes.at(-1)).toEqual(['base', 'dark'])
  await ui.unmount()
})

test('sombrero and bigote change from the pane, kept as /chisme keeps them', async ($, on) => {
  const pane = paneSetup(on)
  const ui = await $.ui.mount(PANE)

  expect(await ui.find({ type: 'Text', text: /^ bordado $/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^ zapata $/ })).toBeTruthy()
  await ui.press({ key: 'next-sombrero' })
  expect(pane.writes.at(-1)).toEqual(['sombrero', 'clásico'])
  expect(await ui.find({ type: 'Text', text: /^ clásico $/ })).toBeTruthy()
  await ui.press({ key: 'prev-bigote' })
  expect(pane.writes.at(-1)).toEqual(['bigote', 'ninguno'])
  expect(await ui.find({ type: 'Text', text: /^ ninguno $/ })).toBeTruthy()

  // With both off the sample logo is Claude as the engine draws it: no hat rows above the head.
  await runChat($, 'sombrero ninguno')
  const head = await ui.find({ type: 'Text', text: '▐▛███▜▌' })
  expect(head).toBeTruthy()
  await ui.unmount()
})

test('the pane keys map to moves, changes and close', () => {
  expect(paneAction('up')).toEqual({ kind: 'move', delta: -1 })
  expect(paneAction('down')).toEqual({ kind: 'move', delta: 1 })
  expect(paneAction('left')).toEqual({ kind: 'change', delta: -1 })
  for (const key of ['right', 'return', 'space', ' ']) {
    expect(paneAction(key)).toEqual({ kind: 'change', delta: 1 })
  }
  expect(paneAction('escape')).toEqual({ kind: 'close' })
  expect(paneAction('q')).toEqual({ kind: 'close' })
  expect(paneAction('x')).toBeNull()
})

test('the close hint closes the pane', async ($, on) => {
  const pane = paneSetup(on)
  const ui = await $.ui.mount(PANE)

  await ui.press({ key: 'close' })
  expect(pane.closed).toEqual(['chisme'])
  await ui.unmount()
})

test('the pane sample is drawn in the selected theme\'s colours', async ($, on) => {
  paneSetup(on)
  const ui = await $.ui.mount(PANE)

  for (let step = 0; step < THEME_NAMES.indexOf('phosphor'); step += 1) {
    await ui.press({ key: 'next-theme' })
  }
  await ui.press({ key: 'next-style' })
  const boxes = await ui.findAll({ type: 'Box' })
  // phosphor in the card style: its border colour and its name and avatar.
  expect(boxes.some(box => box.props.borderStyle === 'single' && box.props.borderColor === '#7dff9a')).toBe(true)
  expect(await ui.find({ type: 'Text', text: /^> you@tty $/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^\$ claude@tty $/ })).toBeTruthy()
  await ui.unmount()
})
