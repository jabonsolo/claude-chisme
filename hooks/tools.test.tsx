import { expect, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import { readSettings } from './settings'
import { engineDraws, EDIT_OUTPUT } from './test-kit'
import { resolveLook } from './themes'

const TOOL_USE = {
  plugin: 'chisme',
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
  plugin: 'chisme',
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

test('a finished tool call draws as one compact line', { options: { toolRows: 'compact' } }, async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(TOOL_USE)

  expect((await ui.find({ type: 'Text', text: /Bash/ }))?.text).toBe(
    '  ⚙ Bash · npm run lint',
  )
  await ui.unmount()
})

test('finished tool calls, runs and subagents draw nothing by default', async ($, on) => {
  engineDraws(on)
  const rows = [
    TOOL_USE,
    { ...TOOL_USE, props: { ...TOOL_USE.props, tool: 'Agent', input: { description: 'x' } } },
    GROUP,
  ]

  for (const row of rows) {
    const ui = await $.ui.mount(row)
    expect(await ui.find({ type: 'Text' })).toBeFalsy()
    await ui.unmount()
  }
})

test('a running tool call keeps the engine row', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({ ...TOOL_USE, props: { ...TOOL_USE.props, isRunning: true } })

  expect(await ui.find({ type: 'Text', text: /engine/ })).toBeTruthy()
  await ui.unmount()
})

test('a failed tool call folds into a line a click opens', async ($, on) => {
  engineDraws(on)

  for (const [flag, outcome] of [['isErrored', 'failed'], ['isInterrupted', 'interrupted']] as const) {
    const ui = await $.ui.mount({ ...TOOL_USE, props: { ...TOOL_USE.props, [flag]: true } })

    expect((await ui.find({ type: 'Button' }))?.text).toBe(`› ⚙ Bash · npm run lint · ${outcome}`)
    expect(await ui.find({ type: 'Text', text: /engine/ })).toBeFalsy()
    expect(await ui.find({ type: 'Text', text: /^▎/ })).toBeTruthy()
    expect(
      (await ui.findAll({ type: 'Box' })).some(
        box => box.props.backgroundColor === resolveLook('classic', readSettings({})).noticeFill,
      ),
    ).toBe(true)

    await ui.press({ key: 'fold:tu-1' })
    expect((await ui.find({ type: 'Button' }))?.text).toMatch(/^⌄ /)
    expect((await ui.find({ type: 'Code' }))?.props).toMatchObject({ language: 'bash' })
    expect(String((await ui.find({ type: 'Code' }))?.props.source)).toMatch(/^\$ npm +run lint$/)
    expect(await ui.find({ type: 'Text', text: /engine/ })).toBeFalsy()

    await ui.press({ key: 'fold:tu-1' })
    await ui.unmount()
  }
})

test('tool results are hidden, failed or ctrl+o ones kept', async ($, on) => {
  engineDraws(on)

  for (const tool of ['Bash', 'Edit']) {
    const hidden = await $.ui.mount({
      ...TOOL_RESULT,
      props: { ...TOOL_RESULT.props, tool },
    })
    expect(await hidden.find({ type: 'Text', text: /engine/ })).toBeFalsy()
    await hidden.unmount()
  }

  for (const flag of ['isErrored', 'isExpanded'] as const) {
    const kept = await $.ui.mount({
      ...TOOL_RESULT,
      props: { ...TOOL_RESULT.props, tool: 'Edit', [flag]: true },
    })
    expect(await kept.find({ type: 'Text', text: /engine/ })).toBeTruthy()
    await kept.unmount()
  }
})

test('a finished edit folds into its diff chip, a click opens the diff', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({
    ...TOOL_USE,
    props: {
      ...TOOL_USE.props,
      tool: 'Edit',
      input: { file_path: EDIT_OUTPUT.filePath },
      output: EDIT_OUTPUT,
    },
  })

  expect((await ui.find({ type: 'Button' }))?.text).toBe('› ✎ …/hooks/register.tsx +2 −1')

  await ui.press({ key: 'fold:tu-1' })
  expect((await ui.find({ type: 'Text', text: '+c' }))?.props.color).toBe('#8fbf7f')
  expect((await ui.find({ type: 'Text', text: '-b' }))?.props.color).toBe('#d98c8c')
  expect(await ui.find({ type: 'Text', text: /^@@ -1,2 \+1,3 @@$/ })).toBeTruthy()
  await ui.unmount()
})

const GROUP = {
  plugin: 'chisme',
  component: 'ToolGroup',
  requestId: 'grp-1',
  surface: 'terminal',
  viewport: { columns: 100, rows: 40 },
  props: {
    calls: [
      { tool: 'Read', input: {}, isRunning: false, isErrored: false, isInterrupted: false },
      { tool: 'Grep', input: {}, isRunning: false, isErrored: false, isInterrupted: false },
      { tool: 'Read', input: {}, isRunning: false, isErrored: false, isInterrupted: false },
    ],
    isActive: false,
    isExpanded: false,
    isCallsOnly: true,
  },
} as const

test('a finished run of calls draws as one activity line', { options: { toolRows: 'compact' } }, async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(GROUP)

  expect((await ui.find({ type: 'Text', text: /⚙/ }))?.text).toBe('  ⚙ Read ×2 · Grep')
  await ui.unmount()

  const live = await $.ui.mount({ ...GROUP, props: { ...GROUP.props, isActive: true } })
  expect(await live.find({ type: 'Text', text: /engine/ })).toBeTruthy()
  await live.unmount()
})

test('a finished subagent call draws as an agent bubble', { options: { toolRows: 'compact', agentNicknames: 'off' } }, async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({
    ...TOOL_USE,
    props: {
      ...TOOL_USE.props,
      tool: 'Agent',
      input: { description: 'Find the CI config', subagent_type: 'Explore', prompt: 'x' },
    },
  })

  expect(await ui.find({ type: 'Text', text: /^◆ Explore $/ })).toBeTruthy()
  expect(
    (await ui.find({ type: 'Text', text: /Find the CI/ }))?.text,
  ).toBe('Find the CI config  ✓ done')
  await ui.unmount()
})

const callAgent = async ($: Parameters<TestBody>[0], id: string, type?: string) =>
  $.tool.call({ tool: 'Agent', tool_use_id: id, ...(type === undefined ? {} : { subagent_type: type }), description: 'Map the repo', prompt: 'x' })

const agentProps = (id: string, type?: string) => ({
  ...TOOL_USE.props,
  tool_use_id: id,
  tool: 'Agent',
  input: { description: 'Find the CI config', ...(type === undefined ? {} : { subagent_type: type }), prompt: 'x' },
})

test('a finished subagent draws under its nickname', { options: { toolRows: 'compact' } }, async ($, on) => {
  engineDraws(on)
  on('tool.call', () => ({ result: { text: 'done' } }))
  await callAgent($, 'toolu_nick', 'Explore')
  const ui = await $.ui.mount({ ...TOOL_USE, requestId: 'toolu_nick', props: agentProps('toolu_nick', 'Explore') })

  expect(await ui.find({ type: 'Text', text: /^◆ The Snoop · Explore $/ })).toBeTruthy()
  await ui.unmount()
})

test('a subagent with no type is nicknamed under the agent label', { options: { toolRows: 'compact' } }, async ($, on) => {
  engineDraws(on)
  on('tool.call', () => ({ result: { text: 'done' } }))
  await callAgent($, 'toolu_nick')
  const ui = await $.ui.mount({ ...TOOL_USE, requestId: 'toolu_nick', props: agentProps('toolu_nick') })

  expect(await ui.find({ type: 'Text', text: /^◆ The Rando · Agent $/ })).toBeTruthy()
  await ui.unmount()
})

test('a second Explore is The Snoop 2', { options: { toolRows: 'compact' } }, async ($, on) => {
  engineDraws(on)
  on('tool.call', () => ({ result: { text: 'done' } }))
  await callAgent($, 'toolu_a', 'Explore')
  await callAgent($, 'toolu_b', 'Explore')
  const ui = await $.ui.mount({ ...TOOL_USE, requestId: 'toolu_b', props: agentProps('toolu_b', 'Explore') })

  expect(await ui.find({ type: 'Text', text: /^◆ The Snoop 2 · Explore $/ })).toBeTruthy()
  await ui.unmount()
})

test('a bubble with no recorded call shows its bare role', { options: { toolRows: 'compact' } }, async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({ ...TOOL_USE, requestId: 'toolu_nick', props: agentProps('toolu_nick', 'Explore') })

  expect(await ui.find({ type: 'Text', text: /^◆ The Snoop · Explore $/ })).toBeTruthy()
  await ui.unmount()
})

test('a failed nickname record toasts and the call still completes', async ($, on) => {
  const toasts: (string | undefined)[] = []
  on('state.set', { plugin: 'chisme', key: 'agents' }, () => ({ deny: 'disk full' }))
  on('ui.toast', (_, e) => {
    toasts.push(e.text)

    return { value: undefined }
  })
  on('tool.call', () => ({ result: { text: 'done' } }))

  const result = await callAgent($, 'toolu_fail', 'Explore')

  expect(result).toEqual({ result: { text: 'done' } })
  expect(toasts).toEqual(["chisme: could not record a subagent's nickname (chisme: $.state.set: disk full)."])
})

test('agent nicknames off keeps the plain type', { options: { toolRows: 'compact', agentNicknames: 'off' } }, async ($, on) => {
  engineDraws(on)
  const props = { ...TOOL_USE.props, tool_use_id: 'toolu_nick', tool: 'Agent', input: { description: 'Find the CI config', subagent_type: 'Explore', prompt: 'x' } }
  const ui = await $.ui.mount({ ...TOOL_USE, requestId: 'toolu_nick', props })

  expect(await ui.find({ type: 'Text', text: /^◆ Explore $/ })).toBeTruthy()
  await ui.unmount()
})

test('a run with a denied call folds into one line', async ($, on) => {
  engineDraws(on)
  const calls = [
    GROUP.props.calls[0],
    { tool: 'Bash', input: {}, isRunning: false, isErrored: true, isInterrupted: false },
  ]
  const ui = await $.ui.mount({ ...GROUP, props: { ...GROUP.props, calls, isCallsOnly: false } })

  expect((await ui.find({ type: 'Button' }))?.text).toBe('› ⚙ Read · Bash · 1 not run or failed')
  expect((await ui.find({ type: 'Text', text: '1 not run or failed' }))?.props.color).toBe('#d7a65f')
  expect((await ui.find({ type: 'Text', text: /^▎/ }))?.props.color).toBe('#4fa3a5')

  await ui.press({ key: 'fold:grp-1' })
  const lines = (await ui.findAll({ type: 'Button' })).map(button => button.text)
  expect(lines).toEqual(['⌄ ⚙ Read · Bash · 1 not run or failed', '› ✓ Read', '› ✗ Bash'])

  await ui.press({ key: 'fold:grp-1:1' })
  expect(await ui.find({ type: 'Text', text: /failed, no output/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /engine/ })).toBeFalsy()
  await ui.unmount()
})

test('a long output pages ten lines at a time', async ($, on) => {
  engineDraws(on)
  const stdout = Array.from({ length: 25 }, (_, index) => `line ${index + 1}`).join('\n')
  const ui = await $.ui.mount({
    ...TOOL_USE,
    props: { ...TOOL_USE.props, isErrored: true, output: { stdout, stderr: '' } },
  })

  await ui.press({ key: 'fold:tu-1' })
  expect((await ui.find({ type: 'Text', text: /^lines/ }))?.text).toBe('lines 1–10 of 25')

  await ui.press({ key: 'down:tu-1' })
  await ui.press({ key: 'down:tu-1' })
  await ui.press({ key: 'down:tu-1' })
  expect((await ui.find({ type: 'Text', text: /^lines/ }))?.text).toBe('lines 16–25 of 25')
  expect(await ui.find({ type: 'Text', text: /^line 25$/ })).toBeTruthy()
  await ui.unmount()
})

test('a finished run with no failure folds into one icon line', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({ ...GROUP, props: { ...GROUP.props, isCallsOnly: false } })

  expect((await ui.find({ type: 'Button' }))?.text).toBe('› ⚙ Read ×2 · Grep')
  await ui.unmount()
})
