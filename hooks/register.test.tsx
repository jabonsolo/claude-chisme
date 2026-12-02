import { expect, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import { bubbleWidth } from './layout'
import { measureText, splitSegments } from './segments'
import { toolSummary } from './summary'

const USER = {
  plugin: 'chat-bubbles',
  component: 'UserMessage',
  requestId: 'msg-1',
  surface: 'terminal',
  viewport: { columns: 100, rows: 40 },
  props: {
    text: 'fix the CI job',
    origin: { kind: 'composer' },
    isExpanded: false,
  },
} as const

const ASSISTANT = {
  plugin: 'chat-bubbles',
  component: 'AssistantMessage',
  requestId: 'msg-2',
  surface: 'terminal',
  viewport: { columns: 100, rows: 40 },
  props: { text: 'Found it: **the lint stage**.', isFirstOfReply: true },
} as const

const engineDraws = (on: Parameters<TestBody>[1]) =>
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

test('your prompt draws as a labelled bubble', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(USER)

  expect((await ui.find({ type: 'Text', text: /^You$/ }))?.text).toBe('You')
  expect((await ui.find({ type: 'Text', text: /fix the CI/ }))?.text).toBe(
    'fix the CI job',
  )
  await ui.unmount()
})

test('the ctrl+o view keeps the engine row', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({
    ...USER,
    props: { ...USER.props, isExpanded: true },
  })

  expect(await ui.find({ type: 'Text', text: /engine/ })).toBeTruthy()
  await ui.unmount()
})

test('a task notification keeps the engine row', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({
    ...USER,
    props: { ...USER.props, origin: { kind: 'task-notification' } },
  })

  expect(await ui.find({ type: 'Text', text: /engine/ })).toBeTruthy()
  await ui.unmount()
})

test('the first block of a reply carries the Claude label', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(ASSISTANT)

  expect(await ui.find({ type: 'Text', text: /^Claude$/ })).toBeTruthy()
  await ui.unmount()
})

test('a later block of a reply has no label', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({
    ...ASSISTANT,
    props: { ...ASSISTANT.props, isFirstOfReply: false },
  })

  expect(await ui.find({ type: 'Text', text: /^Claude$/ })).toBeFalsy()
  await ui.unmount()
})

test('bubbles hug short text and cap long text', () => {
  expect(bubbleWidth('hi', 'You', 100, 0.7)).toBe(12)
  expect(bubbleWidth('x'.repeat(500), 'You', 100, 0.7)).toBe(70)
  expect(bubbleWidth('x'.repeat(500), 'You', undefined, 0.7)).toBe(56)
})

const TOOL_USE = {
  plugin: 'chat-bubbles',
  component: 'ToolUse',
  requestId: 'tu-1',
  surface: 'terminal',
  viewport: { columns: 100, rows: 40 },
  props: {
    tool_use_id: 'tu-1',
    tool: 'Bash',
    input: { command: 'npm   run lint' },
    isRunning: false,
    isErrored: false,
    isInterrupted: false,
    isExpanded: false,
  },
} as const

const TOOL_RESULT = {
  plugin: 'chat-bubbles',
  component: 'ToolResult',
  requestId: 'tu-1',
  surface: 'terminal',
  viewport: { columns: 100, rows: 40 },
  props: {
    tool_use_id: 'tu-1',
    tool: 'Bash',
    output: { stdout: 'ok', stderr: '' },
    isErrored: false,
    isExpanded: false,
  },
} as const

const SPINNER = {
  plugin: 'chat-bubbles',
  component: 'Spinner',
  requestId: 'main',
  surface: 'terminal',
  props: { word: 'Baking', message: null, suffix: '…', mode: 'responding' },
} as const

test('a finished tool call draws as one compact line', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(TOOL_USE)

  expect((await ui.find({ type: 'Text', text: /Bash/ }))?.text).toBe(
    '  ⚙ Bash · npm run lint',
  )
  await ui.unmount()
})

test('a running or failed tool call keeps the engine row', async ($, on) => {
  engineDraws(on)

  for (const flag of ['isRunning', 'isErrored', 'isInterrupted'] as const) {
    const ui = await $.ui.mount({
      ...TOOL_USE,
      props: { ...TOOL_USE.props, [flag]: true },
    })

    expect(await ui.find({ type: 'Text', text: /engine/ })).toBeTruthy()
    await ui.unmount()
  }
})

test('a plain tool result is hidden, a diff is kept', async ($, on) => {
  engineDraws(on)
  const hidden = await $.ui.mount(TOOL_RESULT)

  expect(await hidden.find({ type: 'Text', text: /engine/ })).toBeFalsy()
  await hidden.unmount()

  const kept = await $.ui.mount({
    ...TOOL_RESULT,
    props: { ...TOOL_RESULT.props, tool: 'Edit' },
  })

  expect(await kept.find({ type: 'Text', text: /engine/ })).toBeTruthy()
  await kept.unmount()
})

test('the spinner says Claude is typing, or working during tools', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    const props = e.props as { message: string | null }

    return <Text>{props.message ?? 'engine'}</Text>
  })

  const typing = await $.ui.mount(SPINNER)
  expect(await typing.find({ type: 'Text', text: /Claude is typing/ })).toBeTruthy()
  await typing.unmount()

  const working = await $.ui.mount({
    ...SPINNER,
    props: { ...SPINNER.props, mode: 'tool-use' },
  })
  expect(await working.find({ type: 'Text', text: /Claude is working/ })).toBeTruthy()
  await working.unmount()
})

test('/chat turns the bubbles off', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chat' } }))

  const result = await $.command.run({
    command: 'chat',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 100 },
  })
  expect(result.text).toBe('Chat view off.')

  const ui = await $.ui.mount(USER)
  expect(await ui.find({ type: 'Text', text: /engine/ })).toBeTruthy()
  await ui.unmount()
})

test('a tool summary is one trimmed line', () => {
  expect(toolSummary({ command: 'a\n  b' }, 40)).toBe('a b')
  expect(toolSummary({ file_path: 'x'.repeat(20) }, 5)).toBe('xxxx…')
  expect(toolSummary({ other: 1 }, 40)).toBe('')
  expect(toolSummary(null, 40)).toBe('')
})

test('a reply splits into markdown and fenced code', () => {
  const text = 'Look:\n\n```TS\nconst a = 1\nconst b = 2\n```\nDone.'

  expect(splitSegments(text)).toEqual([
    { kind: 'markdown', text: 'Look:\n' },
    { kind: 'code', language: 'ts', source: 'const a = 1\nconst b = 2' },
    { kind: 'markdown', text: 'Done.' },
  ])
})

test('a fence keeps shorter or other fences inside it', () => {
  const text = '````md\n```js\nx\n```\n````'

  expect(splitSegments(text)).toEqual([
    { kind: 'code', language: 'md', source: '```js\nx\n```' },
  ])
})

test('an unclosed fence runs to the end, a bare fence has no language', () => {
  expect(splitSegments('~~~\nplain\nmore')).toEqual([
    { kind: 'code', language: '', source: 'plain\nmore' },
  ])
})

test('code lines are measured with room for the gutter', () => {
  const measured = measureText(splitSegments('```\nab\n```'))

  expect(measured).toBe(`${' '.repeat(6)}ab`)
})

test('a code block in a reply draws as numbered, highlighted code', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({
    ...ASSISTANT,
    props: { text: 'Here:\n```ts\nconst a = 1\n```', isFirstOfReply: true },
  })

  const code = await ui.find({ type: 'Code' })
  expect(code?.props).toMatchObject({
    source: 'const a = 1',
    language: 'ts',
    startLine: 1,
  })
  await ui.unmount()
})
