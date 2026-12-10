import { expect, mock, test } from 'claude-code/testing'

import { artWidth, charroArt } from './charro'
import { pillText, promptBubbleLines, questionLine } from './system'
import { engineDraws } from './test-kit'

const SYSTEM_ROW = { plugin: 'engine', surface: 'terminal', viewport: { columns: 100, rows: 40 } } as const

test('the question bubble says how many questions wait', () => {
  expect(questionLine([{}])).toBe('A question for you, below:')
  expect(questionLine([{}, {}])).toBe('2 questions for you, below:')
  expect(pillText('(ctrl+b to run in background)')).toBe('ctrl+b to run in background')
})

test('a question dialog gets a Claude bubble above it', async ($, on) => {
  mock.env(on, { TERM_PROGRAM: 'ghostty' })
  const ui = await $.ui.mount({
    ...SYSTEM_ROW,
    component: 'AskUserQuestion',
    requestId: 'q1',
    props: { tool: 'AskUserQuestion', questions: [{ question: 'Which?' }] },
  })
  const texts = (await ui.findAll({ type: 'Text' })).map(node => node.text)

  expect(texts.some(text => text.trim() === 'A question for you, below:')).toBe(true)
  await ui.unmount()
})

test('the background hint draws as a pill, info notices too', async ($, on) => {
  engineDraws(on)
  const hint = await $.ui.mount({
    ...SYSTEM_ROW,
    component: 'ToolProgress',
    requestId: 'p1',
    props: { tool_use_id: 't1', kind: 'background_hint', hint: '(ctrl+b to run in background)' },
  })

  expect(await hint.find({ type: 'Text', text: ' ctrl+b to run in background ' })).toBeTruthy()
  await hint.unmount()

  const notice = await $.ui.mount({
    ...SYSTEM_ROW,
    component: 'InfoNotice',
    requestId: 'n1',
    props: { text: 'Using the team model', command: '/model' },
  })

  expect(await notice.find({ type: 'Text', text: ' Using the team model /model ' })).toBeTruthy()
  await notice.unmount()
})

test('a prompt bubble is drawn as text, its name in the top border', () => {
  expect(promptBubbleLines('✻ Claude', ['May I use Bash?'], 40, 'round')).toEqual({
    top: '╭✻ Claude ────────╮',
    rows: ['May I use Bash?'],
    bottom: '╰─────────────────╯',
    edge: '│',
  })
  expect(promptBubbleLines('✻ Claude', ['x'.repeat(50)], 20, 'single').rows[0]).toBe(`${'x'.repeat(19)}…`)
})

const WELCOME = {
  ...SYSTEM_ROW,
  component: 'Welcome',
  requestId: 'site:welcome',
  props: { version: '2.1.340', model: 'Haiku 5.5', plan: 'Claude Team', cwd: '~/work' as string, agent: null as string | null, isLive: true as boolean },
} as const

const withProps = (props: Partial<typeof WELCOME.props>) => ({ ...WELCOME, props: { ...WELCOME.props, ...props } })

const narrow = (columns: number, props: Partial<typeof WELCOME.props> = {}) => ({
  ...withProps(props),
  viewport: { columns, rows: 40 },
})

const NO_HAT = { options: { sombrero: 'ninguno' } } as const

const PLAIN = { options: { sombrero: 'ninguno', bigote: 'ninguno' } } as const

test('charro Claude greets you', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(WELCOME)

  expect(await ui.find({ type: 'Text', text: '▗███▖' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Claude Code/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /2\.1\.340/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: 'Haiku 5.5 · Claude Team' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: '~/work' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: 'engine' })).toBeFalsy()
  await ui.unmount()
})

test('no sombrero and no bigote keeps the engine logo', PLAIN, async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(WELCOME)

  expect(await ui.find({ type: 'Text', text: 'engine' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: '▐▛███▜▌' })).toBeFalsy()
  await ui.unmount()
})

test('a bigote alone still draws the art', NO_HAT, async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(WELCOME)

  expect(await ui.find({ type: 'Text', text: '▐▛███▜▌' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: 'engine' })).toBeFalsy()
  await ui.unmount()
})

test('an empty folder draws no blank line', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(withProps({ cwd: '' }))

  expect(await ui.find({ type: 'Text', text: '~/work' })).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: /Claude Code/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: 'Haiku 5.5 · Claude Team' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^@/ })).toBeFalsy()
  await ui.unmount()
})

test('the agent name shows when set', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(withProps({ agent: 'reviewer' }))

  expect(await ui.find({ type: 'Text', text: /reviewer/ })).toBeTruthy()
  await ui.unmount()
})

test('a long folder is cut, the art stays', async ($, on) => {
  engineDraws(on)
  const cwd = `~/${'a'.repeat(200)}`
  const ui = await $.ui.mount(narrow(70, { cwd }))

  const artColumns = artWidth(charroArt('bordado', 'zapata'))
  // The info lines get what is left of 70 columns after the card's inset (7), the art and the gap (3).
  const info = (await ui.findAll({ type: 'Box', text: /Claude Code/ })).find(box => box.props.marginTop !== undefined)

  expect((await ui.find({ type: 'Text', text: cwd }))?.props.wrap).toBe('truncate-end')
  expect(info?.props.width).toBe(70 - 7 - artColumns - 3)
  expect(await ui.find({ type: 'Text', text: '▗███▖' })).toBeTruthy()
  await ui.unmount()
})

test('the card hugs its lines, not the terminal', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(narrow(118))
  const boxes = await ui.findAll({ type: 'Box', text: /Claude Code/ })

  expect(boxes.some((box) => box.props.flexGrow !== undefined)).toBe(false)
  expect(boxes.some((box) => box.props.width === 'Haiku 5.5 · Claude Team'.length)).toBe(true)
  await ui.unmount()
})

test('a narrow terminal falls back to the engine logo', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(narrow(30))

  expect(await ui.find({ type: 'Text', text: 'engine' })).toBeTruthy()
  await ui.unmount()
})

test('the resume preview draws the same art', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(withProps({ isLive: false }))

  expect(await ui.find({ type: 'Text', text: '▗███▖' })).toBeTruthy()
  await ui.unmount()
})

test('chisme off keeps the plain logo', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))
  await $.command.run({
    command: 'chisme',
    args: 'off',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 100 },
  })

  const ui = await $.ui.mount(WELCOME)
  expect(await ui.find({ type: 'Text', text: 'engine' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /✻ Claude/ })).toBeFalsy()
  await ui.unmount()
})
