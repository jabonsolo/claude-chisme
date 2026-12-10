import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import { diffChip, diffStat, shortPath } from './diffstat'
import { foldText, formatClock, formatDuration } from './format'
import { borderLabel, bubbleWidth, chatColumns } from './layout'
import { DEFAULTS, readSettings } from './settings'
import { STYLE_NAMES, THEME_NAMES, baseOfTheme, isTheme, resolveBase, nextTheme, randomTheme, resolveLook, themeStyle } from './themes'
import { baseList, parseChat, pickBase, pickStyle, pickTheme, styleList, themeList } from './register'
import { logName } from './bubbles'
import { paneAction } from './pane'
import { holdText, holdsText } from './hold'
import { FRAME_MS, mergeRuns, nextWriting, writingFrame } from './writing-frames'
import type { WritingDesign } from './writing-frames'
import { measureText, splitSegments } from './segments'
import { addHandback, handbackReport, isHandbackText, originView, viaLabel } from './origins'
import { pillText, promptBubbleLines, questionLine } from './system'
import { layoutTable } from './tables'
import { addStamp, isStamped, stampLabel } from './stamps'
import { drawsLinks, linkify, shortUrl, shownText } from './links'
import { groupSummary, toolSummary } from './summary'
import { callView, noticeParts, windowOf } from './window'
import { diagramArt, diagramColours } from './diagrams'
import { NICKNAMES, nicknameOf, subagentHead } from './nicknames'
import { BIGOTES, SOMBREROS, charroArt } from './charro'
import type { ArtRun } from './charro'

const USER = {
  plugin: 'chisme',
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
  plugin: 'chisme',
  component: 'AssistantMessage',
  requestId: 'msg-2',
  surface: 'terminal',
  viewport: { columns: 100, rows: 40 },
  props: { text: 'Found it: **the lint stage**.', isFirstOfReply: true },
} as const

// The engine's own rows, drawn in a terminal that shows links (`env`).
const engineDraws = (
  on: Parameters<TestBody>[1],
  env: Readonly<Record<string, string>> = { TERM_PROGRAM: 'ghostty' },
) => {
  mock.env(on, env)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })
}

test('your prompt draws as a labelled bubble', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(USER)

  expect((await ui.find({ type: 'Text', text: /^◉ You $/ }))?.text).toBe('◉ You ')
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

test('a task notification draws as a notification on the left', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({
    ...USER,
    props: {
      ...USER.props,
      text: 'Background command "npm test" completed\nexit 0',
      origin: { kind: 'task-notification' },
    },
  })

  expect((await ui.find({ type: 'Text', text: /Background/ }))?.text).toBe(
    'Background command "npm test" completed',
  )
  const boxes = await ui.findAll({ type: 'Box' })
  expect(boxes.some(box => box.props.backgroundColor === '#7a8494')).toBe(true)
  expect(await ui.find({ type: 'Text', text: /engine/ })).toBeFalsy()
  await ui.unmount()
})

const noticeProps = (text: string, task: { id?: string; toolUseId?: string; status?: 'completed' | 'failed' }) => ({
  ...USER,
  props: { ...USER.props, text, origin: { kind: 'task-notification' as const }, task },
})

test('a subagent finish notice names its nickname', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(noticeProps('Agent "Answer 2+2" finished', { id: 'a08c4850154c180d6', toolUseId: 'toolu_nick', status: 'completed' }))

  expect((await ui.find({ type: 'Text', text: /Answer 2\+2/ }))?.text).toBe(`${nicknameOf('toolu_nick')} · Answer 2+2 finished`)
  await ui.unmount()
})

test('a subagent notice with no call id is nicknamed from its task id', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(noticeProps('Agent "Answer 2+2" finished', { id: 'a08c4850154c180d6', status: 'completed' }))

  expect((await ui.find({ type: 'Text', text: /Answer 2\+2/ }))?.text).toBe(`${nicknameOf('a08c4850154c180d6')} · Answer 2+2 finished`)
  await ui.unmount()
})

test('a failed subagent notice keeps its warning tail', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(noticeProps('Agent "Answer 2+2" failed', { id: 'a08c4850154c180d6', toolUseId: 'toolu_nick', status: 'failed' }))

  expect((await ui.find({ type: 'Text', text: /Answer 2\+2/ }))?.text).toBe(`${nicknameOf('toolu_nick')} · Answer 2+2 failed`)
  const tail = await ui.find({ type: 'Text', text: /^ failed$/ })
  expect(tail?.props.color).toBe(resolveLook('classic', readSettings({})).warnColor)
  await ui.unmount()
})

test('a stopped subagent notice keeps its warning tail', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(noticeProps('Agent "Answer 2+2" was stopped', { id: 'a08c4850154c180d6', toolUseId: 'toolu_nick' }))

  expect((await ui.find({ type: 'Text', text: /Answer 2\+2/ }))?.text).toBe(`${nicknameOf('toolu_nick')} · Answer 2+2 was stopped`)
  const tail = await ui.find({ type: 'Text', text: /^ was stopped$/ })
  expect(tail?.props.color).toBe(resolveLook('classic', readSettings({})).warnColor)
  await ui.unmount()
})

test('a status word inside the description keeps the nickname', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(noticeProps('Agent "Fix finished tests" finished', { id: 'a08c4850154c180d6', toolUseId: 'toolu_nick', status: 'completed' }))

  expect((await ui.find({ type: 'Text', text: /Fix finished tests/ }))?.text).toBe(`${nicknameOf('toolu_nick')} · Fix finished tests finished`)
  await ui.unmount()
})

test('noticeParts ends the head at the quoted name', () => {
  expect(noticeParts('Agent "Fix finished tests" finished')).toEqual({ head: 'Agent "Fix finished tests"', tail: ' finished', isFailure: false })
  expect(noticeParts('Agent "x" failed: "boom"')).toEqual({ head: 'Agent "x"', tail: ' failed: "boom"', isFailure: true })
  expect(noticeParts('Monitor stopped')).toEqual({ head: 'Monitor', tail: ' stopped', isFailure: true })
})

test('a shell notice keeps the engine wording', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(noticeProps('Background command "npm test" completed (exit code 0)', { id: 'bx1', toolUseId: 'toolu_x', status: 'completed' }))

  expect((await ui.find({ type: 'Text', text: /Background/ }))?.text).toBe('Background command "npm test" completed (exit code 0)')
  await ui.unmount()
})

test('agent nicknames off keeps the engine wording', { options: { agentNicknames: 'off' } }, async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(noticeProps('Agent "Answer 2+2" finished', { id: 'a08c4850154c180d6', toolUseId: 'toolu_nick', status: 'completed' }))

  expect((await ui.find({ type: 'Text', text: /Answer 2\+2/ }))?.text).toBe('Agent "Answer 2+2" finished')
  await ui.unmount()
})

test('subagentHead rewrites only Agent heads', () => {
  expect(subagentHead('Agent "x"', 'Don Chuy')).toBe('Don Chuy · x')
  expect(subagentHead('Background command "x"', 'Don Chuy')).toBeNull()
  expect(subagentHead('Agent ""', 'Don Chuy')).toBe('Don Chuy')
})

test('the first block of a reply carries the Claude label', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(ASSISTANT)

  expect(await ui.find({ type: 'Text', text: /^✻ Claude $/ })).toBeTruthy()
  await ui.unmount()
})

test('a later block of a reply has no label', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({
    ...ASSISTANT,
    props: { ...ASSISTANT.props, isFirstOfReply: false },
  })

  expect(await ui.find({ type: 'Text', text: /Claude/ })).toBeFalsy()
  await ui.unmount()
})

test('bubbles hug short text and cap long text', () => {
  expect(bubbleWidth('hi', 'You', 100, 0.7)).toBe(12)
  expect(bubbleWidth('x'.repeat(500), 'You', 100, 0.7)).toBe(68)
  expect(bubbleWidth('x'.repeat(500), 'You', undefined, 0.7)).toBe(54)
})

test('the border label fits between the corners at every width', () => {
  expect(borderLabel('✻', 'Claude', 30)).toBe('✻ Claude ')
  // corners and one dash stay free: label text is at most width - 4
  expect(borderLabel('✻', 'Claude', 12)).toBe('✻ Claude ')
  expect(borderLabel('✻', 'Claude', 11)).toBe('✻ Clau… ')
  for (let width = 0; width <= 40; width += 1) {
    const label = borderLabel('◆', 'elves-review:bug', width)

    expect(label.length + 2).toBeLessThanOrEqual(Math.max(width - 1, 2))
  }
})

test('a long border label is cut with an ellipsis', () => {
  expect(borderLabel('◆', 'elves-review:synthesizer', 16)).toBe('◆ elves-rev… ')
})

test('a bubble too narrow for a label draws none', () => {
  expect(borderLabel('✻', 'Claude', 5)).toBe('')
  expect(borderLabel('✻', 'Claude', 0)).toBe('')
})

test('bubbles are wide enough for their label in the border', () => {
  expect(bubbleWidth('hi', 'elves-review:bug', 100, 0.7)).toBe(22)
  expect(borderLabel('◆', 'elves-review:bug', 22)).toBe('◆ elves-review:bug ')
})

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

const SPINNER = {
  plugin: 'chisme',
  component: 'Spinner',
  requestId: 'main',
  surface: 'terminal',
  props: { word: 'Baking', message: null, suffix: '…', mode: 'thinking' },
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

    expect((await ui.find({ type: 'Button' }))?.text).toBe(`› Bash · npm run lint · ${outcome}`)
    expect(await ui.find({ type: 'Text', text: /engine/ })).toBeFalsy()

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

const EDIT_OUTPUT = {
  filePath: '/Users/me/mod/hooks/register.tsx',
  structuredPatch: [
    { oldStart: 1, oldLines: 2, newStart: 1, newLines: 3, lines: [' a', '-b', '+c', '+d'] },
  ],
}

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

test('diff stats count patch lines, a new file its lines', () => {
  expect(diffStat({}, EDIT_OUTPUT)).toEqual({
    path: EDIT_OUTPUT.filePath,
    added: 2,
    removed: 1,
  })
  expect(
    diffStat({ file_path: '/a.md' }, { type: 'create', content: 'x\ny\nz', structuredPatch: [] }),
  ).toEqual({ path: '/a.md', added: 3, removed: null })
  expect(diffStat({ notebook_path: '/n.ipynb' }, undefined)).toEqual({
    path: '/n.ipynb',
    added: 0,
    removed: 0,
  })
  expect(diffStat({}, undefined)).toBeNull()
  expect(diffChip({ path: 'a.md', added: 3, removed: null })).toBe('✎ a.md +3 new')
  expect(shortPath('/x/y/z.ts')).toBe('…/y/z.ts')
  expect(shortPath('y/z.ts')).toBe('y/z.ts')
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

test('group summaries count calls by tool in order', () => {
  expect(groupSummary(['Bash', 'Read', 'Bash'])).toBe('Bash ×2 · Read')
  expect(groupSummary([])).toBe('')
})

const COMMAND_OUTPUT = {
  plugin: 'chisme',
  component: 'CommandOutput',
  requestId: 'cmd-1',
  surface: 'terminal',
  viewport: { columns: 100, rows: 40 },
  props: { command: 'roadmap', args: '', text: 'Roadmap pane closed.', isErrored: false },
} as const

test('a command output draws as a notification of the output only', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(COMMAND_OUTPUT)
  expect(await ui.find({ type: 'Text', text: /roadmap/ })).toBeFalsy()
  expect((await ui.find({ type: 'Markdown' }))?.props).toMatchObject({
    text: 'Roadmap pane closed.',
  })
  const boxes = await ui.findAll({ type: 'Box' })
  expect(boxes.some(box => box.props.backgroundColor === '#7a8494')).toBe(true)
  await ui.unmount()

  for (const props of [{ text: '  ' }, { isErrored: true }]) {
    const kept = await $.ui.mount({
      ...COMMAND_OUTPUT,
      props: { ...COMMAND_OUTPUT.props, ...props },
    })
    expect(await kept.find({ type: 'Text', text: /engine/ })).toBeTruthy()
    await kept.unmount()
  }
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

test('/chisme turns the bubbles off', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))

  const result = await $.command.run({
    command: 'chisme',
    args: 'off',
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

const TURN = {
  plugin: 'chisme',
  component: 'TurnDuration',
  requestId: 'turn-1',
  surface: 'terminal',
  viewport: { columns: 100, rows: 40 },
  props: { word: 'Brewed', durationMs: 2000, isExpanded: false },
} as const

const runChat = ($: Parameters<TestBody>[0], args: string) =>
  $.command.run({
    command: 'chisme',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 100 },
  })

test('your label carries your avatar, Claude\'s carries Claude\'s', async ($, on) => {
  engineDraws(on)
  const user = await $.ui.mount(USER)
  expect(await user.find({ type: 'Text', text: /^◉ You $/ })).toBeTruthy()
  await user.unmount()

  const claude = await $.ui.mount(ASSISTANT)
  expect(await claude.find({ type: 'Text', text: /^✻ Claude $/ })).toBeTruthy()
  await claude.unmount()
})

test('a teammate message draws as a bubble with its name', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({
    ...USER,
    props: {
      ...USER.props,
      text: 'Review done, 2 findings.',
      origin: { kind: 'unclassified' },
      from: { name: 'reviewer' },
    },
  })

  expect(await ui.find({ type: 'Text', text: /^◆ reviewer $/ })).toBeTruthy()
  await ui.unmount()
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

test('a finished subagent draws under its nickname', { options: { toolRows: 'compact' } }, async ($, on) => {
  engineDraws(on)
  const props = { ...TOOL_USE.props, tool_use_id: 'toolu_nick', tool: 'Agent', input: { description: 'Find the CI config', subagent_type: 'Explore', prompt: 'x' } }
  const ui = await $.ui.mount({ ...TOOL_USE, requestId: 'toolu_nick', props })

  expect(await ui.find({ type: 'Text', text: new RegExp(`^◆ ${nicknameOf('toolu_nick')} · Explore $`) })).toBeTruthy()
  await ui.unmount()
})

test('a subagent with no type is nicknamed under the agent label', { options: { toolRows: 'compact' } }, async ($, on) => {
  engineDraws(on)
  const props = { ...TOOL_USE.props, tool_use_id: 'toolu_nick', tool: 'Agent', input: { description: 'Find the CI config', prompt: 'x' } }
  const ui = await $.ui.mount({ ...TOOL_USE, requestId: 'toolu_nick', props })

  expect(await ui.find({ type: 'Text', text: new RegExp(`^◆ ${nicknameOf('toolu_nick')} · Agent $`) })).toBeTruthy()
  await ui.unmount()
})

test('agent nicknames off keeps the plain type', { options: { toolRows: 'compact', agentNicknames: 'off' } }, async ($, on) => {
  engineDraws(on)
  const props = { ...TOOL_USE.props, tool_use_id: 'toolu_nick', tool: 'Agent', input: { description: 'Find the CI config', subagent_type: 'Explore', prompt: 'x' } }
  const ui = await $.ui.mount({ ...TOOL_USE, requestId: 'toolu_nick', props })

  expect(await ui.find({ type: 'Text', text: /^◆ Explore $/ })).toBeTruthy()
  await ui.unmount()
})

test('a live turn ends in a time footer, an old one shows its length', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  const clock = mock.clock(on, { now: 1_000_000 })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const old = await $.ui.mount(TURN)
  expect((await old.find({ type: 'Text', text: /2s/ }))?.text).toBe('2s')
  await old.unmount()

  await clock.advance(6000)
  const live = await $.ui.mount({ ...TURN, requestId: 'turn-2' })
  expect((await live.find({ type: 'Text', text: /· 2s/ }))?.text).toMatch(
    /^\d{1,2}:\d{2} (AM|PM) · 2s$/,
  )
  await live.unmount()
})

test('/chisme takes on, off and help', async ($, on) => {
  engineDraws(on)

  expect((await runChat($, '--help')).text).toMatch(/^Usage/)
  expect((await runChat($, 'off')).text).toBe('Chat view off.')
  expect((await runChat($, 'off')).text).toBe('Chat view off.')

  const ui = await $.ui.mount(USER)
  expect(await ui.find({ type: 'Text', text: /engine/ })).toBeTruthy()
  await ui.unmount()

  expect((await runChat($, 'ON')).text).toBe('Chat view on.')
})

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

test('the chat width is capped only when maxWidth is set', () => {
  expect(chatColumns(250, 0)).toBe(250)
  expect(chatColumns(250, 120)).toBe(120)
  expect(chatColumns(100, 120)).toBe(100)
  expect(chatColumns(undefined, 0)).toBe(80)
})

test('times and durations read as Claude Code writes them', () => {
  const morning = new Date(2026, 11, 2, 10, 5).getTime()
  const midnight = new Date(2026, 11, 2, 0, 0).getTime()
  const afternoon = new Date(2026, 11, 2, 13, 30).getTime()

  expect(formatClock(morning)).toBe('10:05 AM')
  expect(formatClock(midnight)).toBe('12:00 AM')
  expect(formatClock(afternoon)).toBe('1:30 PM')
  expect(formatDuration(2000)).toBe('2s')
  expect(formatDuration(64_000)).toBe('1m 4s')
  expect(formatDuration(3_720_000)).toBe('1h 2m')
})

test('a long message folds after the set number of lines', () => {
  const text = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join('\n')

  expect(foldText(text, 15)).toEqual({
    text: Array.from({ length: 15 }, (_, i) => `line ${i + 1}`).join('\n'),
    hiddenLines: 5,
  })
  expect(foldText(text, 0)).toEqual({ text, hiddenLines: 0 })
  expect(foldText('short', 15)).toEqual({ text: 'short', hiddenLines: 0 })
  expect(readSettings({ foldLines: 0 }).foldLines).toBe(0)
  expect(readSettings({}).foldLines).toBe(15)
})

test('a long paste in your bubble shows how much is folded', async ($, on) => {
  engineDraws(on)
  const text = Array.from({ length: 40 }, (_, i) => `log ${i + 1}`).join('\n')
  const ui = await $.ui.mount({ ...USER, props: { ...USER.props, text } })

  expect((await ui.find({ type: 'Text', text: /^…/ }))?.text).toBe(
    '… +25 lines (ctrl+o to see all)',
  )
  await ui.unmount()
})

test('a reply carries its turn time in its bottom border', async ($, on) => {
  engineDraws(on)
  on('turn.complete', () => ({ text: '' }))
  mock.clock(on, { now: new Date(2026, 11, 3, 13, 50).getTime() })

  const first = await $.ui.mount(ASSISTANT)
  await first.unmount()
  await $.turn.complete({
    answer: 'Done.',
    durationMs: 11_000,
    isAborted: false,
    turnId: 't-1',
    reason: 'answer',
  })

  const ui = await $.ui.mount(ASSISTANT)
  expect((await ui.find({ type: 'Text', text: /PM/ }))?.text).toBe(' 1:50 PM · 11s ')
  await ui.unmount()

  const footer = await $.ui.mount({ ...TURN, props: { ...TURN.props, durationMs: 11_400 } })
  expect(await footer.find({ type: 'Text' })).toBeFalsy()
  await footer.unmount()
})

test('stamps keep the newest turns and match a footer by length', () => {
  const kept = addStamp(addStamp(addStamp({}, 'a', 1, 10), 'b', 2, 20), 'c', 3, 30_000, 2)

  expect(Object.keys(kept)).toEqual(['b', 'c'])
  expect(isStamped(kept, 31_500)).toBe(true)
  expect(isStamped(kept, 40_000)).toBe(false)
  expect(stampLabel([new Date(2026, 0, 1, 9, 5).getTime(), 65_000])).toBe('9:05 AM · 1m 5s')
})

test('a run with a denied call folds into one line', async ($, on) => {
  engineDraws(on)
  const calls = [
    GROUP.props.calls[0],
    { tool: 'Bash', input: {}, isRunning: false, isErrored: true, isInterrupted: false },
  ]
  const ui = await $.ui.mount({ ...GROUP, props: { ...GROUP.props, calls, isCallsOnly: false } })

  expect((await ui.find({ type: 'Button' }))?.text).toBe('› Read · Bash · 1 not run or failed')
  expect((await ui.find({ type: 'Text', text: '1 not run or failed' }))?.props.color).toBe('#d7a65f')
  const bars = await ui.findAll({ type: 'Box' })
  expect(bars.some(box => box.props.backgroundColor === '#4fa3a5')).toBe(true)

  await ui.press({ key: 'fold:grp-1' })
  const lines = (await ui.findAll({ type: 'Button' })).map(button => button.text)
  expect(lines).toEqual(['⌄ Read · Bash · 1 not run or failed', '› ✓ Read', '› ✗ Bash'])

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

test('a call window shows the command, then the output or why there is none', () => {
  expect(callView('Bash', { command: 'ls' }, { stdout: 'a\n', stderr: 'b' }, 'ok')).toEqual({
    command: 'ls',
    kind: 'plain',
    path: null,
    startLine: 1,
    lines: ['a', 'b'],
  })
  expect(callView('Bash', { command: 'ls' }, undefined, 'failed').lines).toEqual([
    '(failed, no output)',
  ])
  expect(
    callView(
      'Read',
      { file_path: '/a.ts' },
      { type: 'text', file: { filePath: '/a.ts', content: 'x\ny\n', startLine: 5 } },
      'ok',
    ),
  ).toEqual({ command: null, kind: 'source', path: '/a.ts', startLine: 5, lines: ['x', 'y'] })
  expect(callView('Write', {}, { filePath: '/n.md', content: '# n', structuredPatch: [] }, 'ok').kind).toBe(
    'source',
  )
  expect(windowOf(['a', 'b', 'c'], 5, 2)).toEqual({ lines: ['b', 'c'], offset: 1, total: 3 })
  expect(windowOf(['a', 'b'], -3, 5)).toEqual({ lines: ['a', 'b'], offset: 0, total: 2 })
})

test('a notice splits what ran from how it ended', () => {
  expect(noticeParts('Background command "npm test" completed (exit code 0)')).toEqual({
    head: 'Background command "npm test"',
    tail: ' completed (exit code 0)',
    isFailure: false,
  })
  expect(noticeParts('Background command "x" completed (exit code 2)').isFailure).toBe(true)
  expect(noticeParts('Agent "y" failed').isFailure).toBe(true)
  expect(noticeParts('Something else')).toEqual({ head: 'Something else', tail: '', isFailure: false })
})

test('a summary block draws as a Claude bubble', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({
    ...ASSISTANT,
    props: { text: 'Three files passed review.', isFirstOfReply: false, isSummary: true },
  })

  expect(await ui.find({ type: 'Text', text: /engine/ })).toBeFalsy()
  expect((await ui.find({ type: 'Markdown' }))?.props).toMatchObject({
    text: 'Three files passed review.',
  })
  await ui.unmount()
})

test('code in a command output is highlighted like a reply', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({
    ...COMMAND_OUTPUT,
    props: { ...COMMAND_OUTPUT.props, text: 'Run:\n```sh\nnpm test\n```' },
  })

  expect((await ui.find({ type: 'Code' }))?.props).toMatchObject({ source: 'npm test', language: 'sh' })
  await ui.unmount()
})

test('bare URLs become links to themselves, cut to fit; code and links stay', () => {
  expect(linkify('See https://x.io/a/b.', 40)).toBe('See [https://x.io/a/b](https://x.io/a/b).')
  expect(linkify('[MR](https://x.io/1) and <https://y.io>', 40)).toBe(
    '[MR](https://x.io/1) and <https://y.io>',
  )
  expect(linkify('run `curl https://x.io/a`', 40)).toBe('run `curl https://x.io/a`')
  expect(linkify('(https://x.io/a_(b))', 40)).toBe('([https://x.io/a_(b)](https://x.io/a_(b)))')

  const mr = 'https://gitlab.com/acme/widgets/-/merge_requests/760'
  expect(linkify(mr, 30)).toBe(`[gitlab.com/…merge_requests/760](${mr})`)
  expect(shortUrl(mr, 30)).toHaveLength(30)
  expect(shortUrl('https://short.io/x', 30)).toBe('https://short.io/x')
  expect(shortUrl('https://a-very-long-host-name.example.com/x', 20)).toBe('a-very-long-host-na…')
})

test('the bubble is sized by the cut URL text', () => {
  const url = `https://gitlab.com/${'x'.repeat(100)}/760`

  expect(shownText(`See ${url}.`, 30)).toBe(`See gitlab.com/…${'x'.repeat(14)}/760.`)
})

test('a URL over 60 characters is cut even where it fits', async ($, on) => {
  engineDraws(on)
  const url = `https://docs.gitlab.com/ee/ci/yaml/index.html#${'a'.repeat(60)}`
  const ui = await $.ui.mount({ ...ASSISTANT, viewport: { columns: 300, rows: 40 }, props: { text: url, isFirstOfReply: true } })
  const label = /^\[(.*)\]\(/.exec(String((await ui.find({ type: 'Markdown' }))?.props.text))?.[1] ?? ''

  expect(label).toHaveLength(60)
  expect(label.startsWith('docs.gitlab.com/…')).toBe(true)
  await ui.unmount()
})

test('a reply with a long URL links it under a cut label', async ($, on) => {
  engineDraws(on)
  const url = `https://gitlab.com/acme/x/-/merge_requests/1?${'q'.repeat(150)}`
  const ui = await $.ui.mount({ ...ASSISTANT, props: { text: `See ${url}`, isFirstOfReply: true } })
  const text = String((await ui.find({ type: 'Markdown' }))?.props.text)

  expect(text).toMatch(/^See \[gitlab\.com\/…q+\]\(https:\/\/gitlab\.com\/acme\/x\/-\/merge_requests\/1\?q+\)$/)
  expect(text.indexOf('](')).toBeLessThan(100)
  await ui.unmount()
})

test('links open from their text everywhere but a linkless terminal', () => {
  expect(drawsLinks('ghostty', undefined)).toBe(true)
  expect(drawsLinks(undefined, undefined)).toBe(true)
  expect(drawsLinks('herdr', undefined)).toBe(false)
  expect(drawsLinks('herdr', '1')).toBe(true)
  expect(drawsLinks('ghostty', '0')).toBe(false)
})

test('in a terminal that drops links a URL is drawn whole', async ($, on) => {
  engineDraws(on, { TERM_PROGRAM: 'herdr' })
  const url = `https://docs.gitlab.com/ee/ci/yaml/index.html#${'a'.repeat(60)}`
  const ui = await $.ui.mount({ ...ASSISTANT, viewport: { columns: 300, rows: 40 }, props: { text: `See ${url}`, isFirstOfReply: true } })

  expect(String((await ui.find({ type: 'Markdown' }))?.props.text)).toBe(`See ${url}`)
  await ui.unmount()
})

// A hand-back as the engine frames it at prompt.submit: the report indented, then the closing tag.
const HANDBACK_TEXT = [
  'Another Claude session sent a message:',
  '<agent-message from="a08c4850154c180d6">',
  '[Subagent hand-back] The text below is the final report of a subagent this session delegated to. The report follows:',
  '  Verdict: approve.',
  '  Two nits, both optional.',
  '</agent-message>',
  '',
  'That "other Claude session" is a subagent.',
].join('\n')

test('a hand-back report is read from its framing, and matched with whitespace collapsed', () => {
  expect(handbackReport(HANDBACK_TEXT)).toBe('Verdict: approve. Two nits, both optional.')
  expect(handbackReport('Another Claude session sent a message: the deploy finished.')).toBeNull()

  const held = addHandback([], 'Verdict: approve. Two nits, both optional.')
  expect(isHandbackText(held, 'Verdict: approve.\nTwo nits, both optional.\n')).toBe(true)
  expect(isHandbackText(held, 'Verdict: approve.')).toBe(false)
  expect(addHandback(Array.from({ length: 50 }, (_, i) => `r${i}`), 'new')).toHaveLength(50)
})

test('a subagent hand-back recorded at submit draws nothing', async ($, on) => {
  engineDraws(on)
  on('prompt.submit', ($, e) => ({ text: e.text }))
  await $.prompt.submit({ text: HANDBACK_TEXT, wait: false, origin: { kind: 'peer' } })

  const ui = await $.ui.mount({
    ...USER,
    props: {
      ...USER.props,
      text: 'Verdict: approve.\nTwo nits, both optional.',
      origin: { kind: 'peer' },
      from: { name: 'general-purpose' },
    },
  })

  expect(await ui.findAll({ type: 'Text' })).toHaveLength(0)
  await ui.unmount()
})

test('a message from another session draws as a bubble under its name', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({
    ...USER,
    props: {
      ...USER.props,
      text: 'The deploy finished, you can merge.',
      origin: { kind: 'peer' },
      from: { name: 'api-work' },
    },
  })

  expect(await ui.find({ type: 'Text', text: /^◆ api-work · session $/ })).toBeTruthy()
  await ui.unmount()
})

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

test('/chisme theme redraws bubbles in the theme', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))

  mock.store(on)
  expect((await runChat($, 'theme phosphor')).text).toMatch(/^Theme: phosphor\..*; bar bubbles\.$/)
  // In a card, to see the theme's border and flat edge.
  await runChat($, 'style card')

  const user = await $.ui.mount(USER)
  expect(await user.find({ type: 'Text', text: /^> you@tty $/ })).toBeTruthy()
  const boxes = await user.findAll({ type: 'Box' })
  expect(boxes.some(box => box.props.borderStyle === 'single' && box.props.borderColor === '#7dff9a')).toBe(true)
  // A flat theme draws no raised edge.
  expect(boxes.filter(box => box.props.backgroundColor === '#04210f')).toHaveLength(1)
  await user.unmount()

  const claude = await $.ui.mount(ASSISTANT)
  expect(await claude.find({ type: 'Text', text: /^\$ claude@tty $/ })).toBeTruthy()
  await claude.unmount()
})

test('an unknown theme lists the themes and changes nothing', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))

  expect((await runChat($, 'theme mauve')).text).toMatch(/^No theme "mauve"/)
  const ui = await $.ui.mount(USER)
  expect(await ui.find({ type: 'Text', text: /^◉ You $/ })).toBeTruthy()
  await ui.unmount()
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

test('the spinner speaks the theme\'s words', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    const props = e.props as { message: string | null }

    return <Text>{props.message ?? 'engine'}</Text>
  })
  on('command.register', () => ({ value: { command: 'chisme' } }))
  mock.store(on)
  await runChat($, 'theme ember')

  const ui = await $.ui.mount(SPINNER)
  expect(await ui.find({ type: 'Text', text: /Claude is stoking the fire/ })).toBeTruthy()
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

test('a chosen style wins over the theme\'s own; auto follows the theme', () => {
  const settings = readSettings({})

  expect(themeStyle('irc')).toBe('log')
  expect(resolveLook('irc', settings).style).toBe('log')
  expect(resolveLook('irc', settings, 'pill').style).toBe('pill')
  expect(resolveLook('irc', settings, 'auto').style).toBe('log')
  expect(resolveLook('classic', settings).style).toBe('card')
})

test('a log names the speaker IRC style', () => {
  expect(logName('@', '<claude>')).toBe('@ <claude>')
  expect(logName('✻', 'Claude')).toBe('✻ Claude:')
})

const drawIn = async (
  $: Parameters<TestBody>[0],
  style: string,
  message: Parameters<Parameters<TestBody>[0]['ui']['mount']>[0],
) => {
  await runChat($, `style ${style}`)

  return $.ui.mount(message)
}

test('every style draws your prompt and Claude\'s reply with their names', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))
  mock.store(on)

  for (const style of STYLE_NAMES) {
    const user = await drawIn($, style, USER)
    expect(await user.find({ type: 'Text', text: /fix the CI job/ })).toBeTruthy()
    expect(await user.find({ type: 'Text', text: /You/ })).toBeTruthy()
    await user.unmount()

    const claude = await drawIn($, style, ASSISTANT)
    expect(await claude.find({ type: 'Markdown' })).toBeTruthy()
    expect(await claude.find({ type: 'Text', text: /Claude/ })).toBeTruthy()
    await claude.unmount()
  }
})

test('pill drops the border and caps the fill; bar draws a bar in your colour', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))
  mock.store(on)

  const pill = await drawIn($, 'pill', USER)
  const pillBoxes = await pill.findAll({ type: 'Box' })
  expect(pillBoxes.some(box => box.props.borderStyle !== undefined)).toBe(false)
  expect(pillBoxes.some(box => box.props.backgroundColor === DEFAULTS.user.fill)).toBe(true)
  expect(await pill.find({ type: 'Text', text: /^▄+$/ })).toBeTruthy()
  expect(await pill.find({ type: 'Text', text: /^◉ You$/ })).toBeTruthy()
  await pill.unmount()

  await runChat($, 'theme neon')
  const bar = await drawIn($, 'bar', USER)
  const barBoxes = await bar.findAll({ type: 'Box' })
  expect(barBoxes.some(box => box.props.backgroundColor === '#ff4fd8' && box.props.width === 1)).toBe(true)
  await bar.unmount()
})

test('shadow shades down and right; tail hangs a tail under the corner', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))
  mock.store(on)

  const shadow = await drawIn($, 'shadow', ASSISTANT)
  expect(await shadow.find({ type: 'Text', text: /^░+$/ })).toBeTruthy()
  await shadow.unmount()

  const left = await drawIn($, 'tail', ASSISTANT)
  expect(await left.find({ type: 'Text', text: '◤' })).toBeTruthy()
  await left.unmount()

  const right = await drawIn($, 'tail', USER)
  expect(await right.find({ type: 'Text', text: '◥' })).toBeTruthy()
  await right.unmount()
})

test('log puts the name before the text; a later part lines up under it', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))
  mock.store(on)
  await runChat($, 'theme irc')

  const first = await $.ui.mount(ASSISTANT)
  expect(await first.find({ type: 'Text', text: '@ <claude>' })).toBeTruthy()
  expect((await first.findAll({ type: 'Box' })).some(box => box.props.borderStyle !== undefined)).toBe(false)
  await first.unmount()

  const later = await $.ui.mount({ ...ASSISTANT, props: { ...ASSISTANT.props, isFirstOfReply: false } })
  expect(await later.find({ type: 'Text', text: /claude/ })).toBeFalsy()
  expect((await later.findAll({ type: 'Box' })).some(box => box.props.width === 11)).toBe(true)
  await later.unmount()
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

test('reply text is held back until its block is over', async () => {
  const log: string[] = []
  const chunks = [
    { kind: 'engine', id: 'e1' },
    { kind: 'text', id: 't1' },
    { kind: 'text', id: 't2' },
    { kind: 'engine', id: 'e2' },
    { kind: 'tool', id: 'u1' },
    { kind: 'text', id: 't3' },
  ]
  async function* source() {
    for (const chunk of chunks) {
      log.push(`made ${chunk.id}`)
      yield chunk
    }
  }

  async function* withResult() {
    yield* source()

    return 'done'
  }
  const held = holdText(withResult())

  let step = await held.next()

  while (step.done !== true) {
    log.push(`shown ${step.value.id}`)
    step = await held.next()
  }

  expect(step.value).toBe('done')
  expect(log).toEqual([
    'made e1', 'shown e1',
    'made t1', 'made t2', 'made e2', 'made u1',
    'shown t1', 'shown t2', 'shown e2', 'shown u1',
    'made t3', 'shown t3',
  ])
})

test('turn.step passes every chunk and the result on', async ($, on) => {
  drawsOn(on)
  const RESULT = {
    turnId: 't', index: 0, answer: 'Hello', toolUses: [], stopReason: 'end_turn', usage: null,
  } as const
  on('turn.step', async function* () {
    yield { kind: 'text', index: 0, text: 'Hel' } as const
    yield { kind: 'text', index: 0, text: 'lo' } as const
    yield { kind: 'stop', stopReason: 'end_turn', usage: null } as const

    return RESULT
  })

  const stream = $.turn.step({ turnId: 't', index: 0, model: 'opus', messageCount: 1 })
  const kinds: string[] = []

  // The stream's last step carries the result (`stream.result` stays unset here).
  let step = await stream.next()

  while (step.done !== true) {
    const chunk = step.value
    kinds.push(chunk.kind === 'text' ? chunk.text : chunk.kind)
    step = await stream.next()
  }

  expect(kinds).toEqual(['Hel', 'lo', 'stop'])
  expect(step.value).toEqual(RESULT)
})

// The surfaces the session draws on: a terminal alone unless a test says otherwise.
const drawsOn = (on: Parameters<TestBody>[1], surfaces: readonly ('terminal' | 'desktop' | 'mobile')[] = ['terminal']) =>
  on('session.surfaces', () => ({ value: surfaces }))

test('while Claude writes, an animated typing bubble stands in for the spinner', async ($, on) => {
  engineDraws(on)
  drawsOn(on)
  const RESPONDING = { ...SPINNER, viewport: { columns: 100, rows: 40 }, props: { ...SPINNER.props, mode: 'responding' } } as const
  const ui = await $.ui.mount(RESPONDING)

  expect((await ui.find({ type: 'Client', key: 'writing' }))?.props.module).toBe('hooks/writing.tsx')
  expect(await ui.find({ type: 'Text', text: /Claude/ })).toBeTruthy()
  // dots: the first dot lifted, then the second one a frame later.
  expect(await ui.find({ in: 'writing', type: 'Text', text: /^●$/ })).toBeTruthy()
  await ui.advance(FRAME_MS)
  expect((await ui.findAll({ in: 'writing', type: 'Text' })).map(t => t.text).join('')).toMatch(/^• ● •/)

  // A click moves to the next design.
  await ui.pointer({ type: 'up', x: 0, y: 0, button: 'left', in: 'writing' })
  await ui.redraw()
  expect(await ui.find({ in: 'writing', type: 'Text', text: /is writing/ })).toBeTruthy()
  await ui.unmount()
})

test('/chisme writing picks a design; plain keeps the engine line', async ($, on) => {
  drawsOn(on)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    const props = e.props as { message: string | null }

    return <Text>{props.message ?? 'engine'}</Text>
  })
  on('command.register', () => ({ value: { command: 'chisme' } }))
  mock.store(on)

  expect((await runChat($, 'writing')).text).toContain('**dots** (current)')
  expect((await runChat($, 'writing quill')).text).toContain('Typing bubble: quill')
  expect((await runChat($, 'writing wobbly')).text).toContain('No typing bubble design')

  const RESPONDING = { ...SPINNER, viewport: { columns: 100, rows: 40 }, props: { ...SPINNER.props, mode: 'responding' } } as const
  const quill = await $.ui.mount(RESPONDING)
  expect(await quill.find({ in: 'writing', type: 'Text', text: /chars/ })).toBeTruthy()
  await quill.unmount()

  await runChat($, 'writing plain')
  const plain = await $.ui.mount(RESPONDING)
  expect(await plain.find({ type: 'Text', text: /^writing$/ })).toBeTruthy()
  expect(await plain.find({ type: 'Client' })).toBeFalsy()
  await plain.unmount()
})

test('typing designs draw their frames', () => {
  const at = (design: WritingDesign, tick: number, chars = 0) =>
    writingFrame({ design, tick, chars, columns: 30 }).map(line => line.map(run => run.text).join(''))

  expect(at('dots', 0)).toEqual(['● • •   0s'])
  expect(at('dots', 7)).toEqual(['• • ●   0s'])
  expect(at('dots', 9)).toEqual(['• • •   1s'])
  expect(at('shimmer', 4)[0]).toMatch(/^Claude is writing/)
  expect(at('quill', 0, 0)[0]).toMatch(/^✎ ▸▱{15}  0 chars · 0s$/)
  expect(at('quill', 1, 600)[0]).toMatch(/^✐ ▰{10}▹▱{5}  600 chars · 0s$/)
  expect(at('quill', 1, 5000)[0]).toMatch(/^✐ ▰{16}  5\.0k chars/)
  expect(at('ghost', 0, 0)).toHaveLength(1)
  expect(at('ghost', 0, 170)).toHaveLength(3)
  expect(at('ghost', 0, 10_000)).toHaveLength(6)
  expect(nextWriting('plain')).toBe('dots')
  expect(mergeRuns([{ text: 'a', tone: 'dim' }, { text: 'b', tone: 'dim' }, { text: 'c', tone: 'bright' }])).toEqual([
    { text: 'ab', tone: 'dim' },
    { text: 'c', tone: 'bright' },
  ])
})

test('a cut-off stream lets its held text through before the error', async () => {
  async function* source() {
    yield { kind: 'text', id: 't1' }
    yield { kind: 'text', id: 't2' }
    throw new Error('interrupted')
  }
  const shown: string[] = []
  const held = holdText(source())

  await expect((async () => {
    for (let step = await held.next(); step.done !== true; step = await held.next()) {
      shown.push(step.value.id)
    }
  })()).rejects.toThrow('interrupted')
  expect(shown).toEqual(['t1', 't2'])
})

test('reply text is held only where every surface is a terminal', () => {
  expect(holdsText(['terminal'])).toBe(true)
  expect(holdsText(['terminal', 'mobile'])).toBe(false)
  expect(holdsText(['desktop'])).toBe(false)
  expect(holdsText([])).toBe(false)
})

test('with an app attached the spinner keeps its words, no typing bubble', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    const props = e.props as { message: string | null }

    return <Text>{props.message ?? 'engine'}</Text>
  })
  drawsOn(on, ['terminal', 'mobile'])

  const ui = await $.ui.mount({ ...SPINNER, viewport: { columns: 100, rows: 40 }, props: { ...SPINNER.props, mode: 'responding' } })
  expect(await ui.find({ type: 'Client' })).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: /Claude is typing/ })).toBeTruthy()
  await ui.unmount()
})

const TABLE_REPLY = [
  'Tools:',
  '',
  '| Tool | Purpose | Notes |',
  '|---|:-:|--:|',
  '| Hammer | Drives **nails** into wood and other materials | Pick the `weight` |',
  '| Level | Checks a [surface](https://x.io) | Digital ones read angles |',
  '',
  'Done.',
].join('\n')

test('a table becomes its own segment, cells as plain text', () => {
  const segments = splitSegments(TABLE_REPLY)

  expect(segments.map(segment => segment.kind)).toEqual(['markdown', 'table', 'markdown'])
  expect(segments[1]).toEqual({
    kind: 'table',
    table: {
      header: ['Tool', 'Purpose', 'Notes'],
      align: ['left', 'center', 'right'],
      rows: [
        ['Hammer', 'Drives nails into wood and other materials', 'Pick the weight'],
        ['Level', 'Checks a surface', 'Digital ones read angles'],
      ],
    },
  })
  expect(splitSegments('a | b\nno delimiter')).toEqual([{ kind: 'markdown', text: 'a | b\nno delimiter' }])
})

test('a table is laid out to fit its width, cells wrapped', () => {
  const [, segment] = splitSegments(TABLE_REPLY)
  const table = segment?.kind === 'table' ? segment.table : { header: [], align: [], rows: [] }
  const lines = layoutTable(table, 40)

  expect(lines.every(line => Array.from(line.text).length <= 40)).toBe(true)
  expect(lines[0]?.text.startsWith('┌')).toBe(true)
  expect(lines.at(-1)?.text.startsWith('└')).toBe(true)
  expect(lines.filter(line => line.isHeader).map(line => line.text.includes('Tool'))).toContain(true)
  expect(lines.map(line => line.text).join('\n')).toContain('materials')
})

test('a table too wide for any column layout draws as a list', () => {
  const [, segment] = splitSegments(TABLE_REPLY)
  const table = segment?.kind === 'table' ? segment.table : { header: [], align: [], rows: [] }
  const lines = layoutTable(table, 14)

  expect(lines[0]).toEqual({ text: 'Hammer', isHeader: true })
  expect(lines[1]?.text.startsWith('• Purpose:')).toBe(true)
  expect(lines.every(line => Array.from(line.text).length <= 14)).toBe(true)
})

test('a reply table stays inside its bubble', async ($, on) => {
  engineDraws(on)
  const wide = [
    '| Tool | Purpose | Notes | Example |',
    '|---|---|---|---|',
    `| Hammer | ${'drives nails '.repeat(6)}| ${'pick weight '.repeat(6)}| ${'floor boards '.repeat(6)}|`,
  ].join('\n')
  const ui = await $.ui.mount({ ...ASSISTANT, viewport: { columns: 90, rows: 40 }, props: { text: wide, isFirstOfReply: true } })
  const rows = (await ui.findAll({ type: 'Text' })).map(node => node.text)
  const tableRows = rows.filter(text => /^[┌│├└]/.test(text))

  expect(tableRows.length).toBeGreaterThan(4)
  expect(Math.max(...tableRows.map(text => Array.from(text).length))).toBeLessThanOrEqual(90 - 2 - 4)
  await ui.unmount()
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

test('a message from your phone is your bubble, marked remote', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({ ...USER, props: { ...USER.props, origin: { kind: 'bridge' } } })

  expect(await ui.find({ type: 'Text', text: /You · remote $/ })).toBeTruthy()
  await ui.unmount()
})

test('a scheduled prompt draws as a notification', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({
    ...USER,
    props: { ...USER.props, text: 'check the deploy\nmore', origin: { kind: 'scheduled-trigger' } },
  })

  expect(await ui.find({ type: 'Text', text: /↻ scheduled/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: / · check the deploy$/ })).toBeTruthy()
  await ui.unmount()
})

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

  const artColumns = Math.max(...charroArt('bordado', 'zapata').map(row => row.reduce((sum, run) => sum + Array.from(run.text).length, 0)))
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

test('a prompt sent from the phone is labelled remote, though its row says composer', async ($, on) => {
  engineDraws(on)
  on('prompt.submit', ($, e) => ({ text: e.text }))
  await $.prompt.submit({ text: 'phone test', wait: false, origin: { kind: 'bridge' } })

  const remote = await $.ui.mount({ ...USER, props: { ...USER.props, text: 'phone test' } })
  expect(await remote.find({ type: 'Text', text: /You · remote $/ })).toBeTruthy()
  await remote.unmount()

  const typed = await $.ui.mount({ ...USER, requestId: 'msg-9', props: { ...USER.props, text: 'typed here' } })
  expect(await typed.find({ type: 'Text', text: /You · remote/ })).toBeFalsy()
  await typed.unmount()
})

const themeRow = (value: string) =>
  ({ key: 'theme', label: 'Theme', kind: 'choice', value, provider: { plugin: 'engine', tier: 'core' }, isLocked: false }) as const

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

const startSession = ($: Parameters<TestBody>[0]) =>
  $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

const claudeFill = async ($: Parameters<TestBody>[0]) => {
  const ui = await $.ui.mount(ASSISTANT)
  const boxes = await ui.findAll({ type: 'Box' })
  await ui.unmount()

  return boxes.find(box => box.props.backgroundColor !== undefined)?.props.backgroundColor
}

const baseSession = (on: Parameters<TestBody>[1], stored: Record<string, unknown> = { theme: 'noir' }) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.store(on, stored)
  mock.clock(on, { now: 1_000_000 })
}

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

test('/chisme base overrides auto and reports what auto resolved to', async ($, on) => {
  baseSession(on)
  on('config.list', () => ({ value: [themeRow('light')] }))
  await startSession($)

  expect((await runChat($, 'base')).text).toMatch(/\*\*auto\*\* \(current\): follows Claude Code's theme, light now/)
  expect((await runChat($, 'base dark')).text).toBe('Base: dark. Colours for a dark terminal.')
  expect(await claudeFill($)).toBe('#2a2a2a')
  expect((await runChat($, 'base auto')).text).toBe("Base: auto, light (Claude Code's theme).")
  expect(await claudeFill($)).toBe('#f2f2f2')
  expect((await runChat($, 'base light')).text).toBe('Base: light. Colours for a light terminal.')
  expect((await runChat($, 'base sepia')).text).toMatch(/^No base "sepia"\.\n\n/)
})

test('a base chosen in an earlier session comes back at start', async ($, on) => {
  baseSession(on, { theme: 'noir', base: 'light' })
  on('config.list', () => ({ value: [themeRow('dark')] }))
  await startSession($)

  expect(await claudeFill($)).toBe('#f2f2f2')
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

// WCAG 2.x relative luminance and contrast ratio of two #rrggbb colours.
const luminance = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map(at => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255

    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })

  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const contrast = (a: string, b: string): number => {
  const [high = 0, low = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x)

  return (high + 0.05) / (low + 0.05)
}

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
    }
  }
  expect(misses).toEqual([])
})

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

test('bare /chisme opens the settings pane, /chisme help prints the usage', async ($, on) => {
  const opened: unknown[] = []
  on('command.register', () => ({ value: { command: 'chisme' } }))
  on('ui.open', (_, e) => {
    opened.push(e)

    return { value: { isPlaced: true } }
  })

  const result = await runChat($, '')
  expect(result.text).toMatch(/settings opened/)
  expect(opened).toMatchObject([{ id: 'chisme', focus: true, closeOnEscape: true, backgroundColor: 'transparent' }])
  expect((await runChat($, 'help')).text).toMatch(/^Usage: \/chisme\. With no argument it opens the settings pane/)
  expect(opened).toHaveLength(1)
})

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

const FLOW = 'graph LR\nA[Lint] --> B[Test]'

test('a Mermaid source draws as art when it fits, else null', () => {
  const art = diagramArt(FLOW, 80)

  expect(art).not.toBeNull()
  expect(art?.plain.join('\n')).toMatch(/Lint/)
  expect(art?.plain.join('\n')).toMatch(/Test/)
  expect(art?.width).toBeLessThanOrEqual(80)
  expect(diagramArt(FLOW, 5)).toBeNull()
  expect(diagramArt('not a diagram', 80)).toBeNull()
  expect(diagramArt('', 80)).toBeNull()
})

test('a Mermaid source is laid out once for every ask', () => {
  expect(diagramArt(FLOW, 80)).toBe(diagramArt(FLOW, 200))
})

test('a Mermaid block measures as its art and padding, in columns', () => {
  // Wide characters: the label row is fewer code units than columns.
  const wide = 'graph LR\nA[日本語の手順] --> B[テスト]'
  const art = diagramArt(wide, Number.POSITIVE_INFINITY)
  const measured = measureText(splitSegments(`\`\`\`mermaid\n${wide}\n\`\`\``)).split('\n')

  expect(measured).toHaveLength(art?.plain.length ?? -1)
  expect(measured.every(line => line.length === (art?.width ?? 0) + 2)).toBe(true)
})

test('a Mermaid block with wide characters or a long URL still draws as a diagram', async ($, on) => {
  engineDraws(on)

  for (const source of [
    'graph LR\nA[日本語の手順] --> B[テスト]',
    'graph LR\nA[https://gitlab.com/eyeo/some/group/project/-/merge_requests/760/diffs] --> B[Done]',
  ]) {
    const ui = await $.ui.mount({
      ...ASSISTANT,
      viewport: { columns: 200, rows: 40 },
      props: { text: `\`\`\`mermaid\n${source}\n\`\`\``, isFirstOfReply: true },
    })

    expect(await ui.find({ type: 'Code' })).toBeFalsy()
    await ui.unmount()
  }
})

test('diagram colours follow the theme on both bases', () => {
  const settings = readSettings({})

  for (const base of ['dark', 'light'] as const) {
    const look = resolveLook('neon', settings, undefined, base)
    const colours = diagramColours(look)

    expect(colours.border).toBe(look.claude.color)
    expect(colours.edge).toBe(look.noticeColor)
    expect(colours.text).toBeUndefined()
  }
})

test('a Mermaid block in a reply draws as a diagram, not code', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({
    ...ASSISTANT,
    props: { text: `The flow:\n\`\`\`mermaid\n${FLOW}\n\`\`\``, isFirstOfReply: true },
  })
  const rows = (await ui.findAll({ type: 'Text' })).map(node => node.text)

  expect(await ui.find({ type: 'Code' })).toBeFalsy()
  expect(rows.some(text => /Lint/.test(text) && /Test/.test(text))).toBe(true)
  await ui.unmount()
})

test('a Mermaid block too wide for the bubble draws as its source', async ($, on) => {
  engineDraws(on)
  const steps = Array.from({ length: 12 }, (_, i) => `N${i}[Step number ${i}] --> N${i + 1}[Step number ${i + 1}]`)
  const wide = `graph LR\n${steps.join('\n')}`
  const ui = await $.ui.mount({
    ...ASSISTANT,
    viewport: { columns: 60, rows: 40 },
    props: { text: `\`\`\`mermaid\n${wide}\n\`\`\``, isFirstOfReply: true },
  })

  expect((await ui.find({ type: 'Code' }))?.props).toMatchObject({ language: 'mermaid', source: wide })
  await ui.unmount()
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

test('a nickname is stable, gender-matched, and every one is reachable', () => {
  expect(nicknameOf('toolu_01WRSiT2pSFngf4RZB7TFWSE')).toBe(nicknameOf('toolu_01WRSiT2pSFngf4RZB7TFWSE'))
  expect(NICKNAMES).toHaveLength(180)
  expect(new Set(NICKNAMES).size).toBe(180)
  expect(NICKNAMES[0]).toBe('Tía Lupe')
  expect(NICKNAMES[89]).toBe('Seño Cata')
  expect(NICKNAMES[90]).toBe('Tío Beto')
  expect(NICKNAMES[179]).toBe('Profe Tito')
  expect(NICKNAMES).toContain('Comadre Lupe')
  expect(NICKNAMES).toContain('Don Chuy')
  expect(NICKNAMES).not.toContain('Don Lupe')
  expect(NICKNAMES).not.toContain('Tía Beto')
  const seen = new Set(Array.from({ length: 5000 }, (_, i) => nicknameOf(`toolu_${i}`)))
  expect(seen.size).toBe(180)
  expect(NICKNAMES).toContain(nicknameOf(''))
})

const glyphs = (art: ArtRun[][]) => art.map(row => row.map(run => run.text).join(''))

test('charro: the default is a bordado sombrero over a zapata bigote', () => {
  expect(glyphs(charroArt('bordado', 'zapata'))).toEqual([
    '    ▗███▖    ',
    '▙   ▄▄▄▄▄   ▟',
    '▙█▟▙█▟▙█▟▙█▟█',
    '   ▐▛███▜▌   ',
    '  ▝▜█▄▄▄█▛▘  ',
    '    ▘▘ ▝▝    ',
  ])
})

test('charro: clásico and fino', () => {
  expect(glyphs(charroArt('clásico', 'fino'))).toEqual([
    '    ▄███▄    ',
    '█▄▄▄▄▄▄▄▄▄▄▄█',
    '   ▐▛███▜▌   ',
    '  ▝▜▙▄▄▄▟▛▘  ',
    '    ▘▘ ▝▝    ',
  ])
})

test('charro: no sombrero and no bigote is Claude as Claude Code draws it', () => {
  expect(glyphs(charroArt('ninguno', 'ninguno'))).toEqual([' ▐▛███▜▌ ', '▝▜█████▛▘', '  ▘▘ ▝▝  '])
  expect(charroArt('ninguno', 'ninguno').flat().filter(run => run.text.trim() !== '').every(run => run.color === '#d77757' && [undefined, '#000000'].includes(run.backgroundColor))).toBe(true)
  const head = charroArt('ninguno', 'ninguno')[0]!
  expect(head.find(run => run.text === '▛')?.backgroundColor).toBe('#000000')
  expect(head.find(run => run.text === '▜')?.backgroundColor).toBe('#000000')
})

test('charro: every sombrero goes with every bigote', () => {
  for (const sombrero of SOMBREROS) {
    for (const bigote of BIGOTES) {
      expect(() => charroArt(sombrero, bigote)).not.toThrow()
    }
  }
})

test('charro: the hatband is green, white, red', () => {
  // The band is the bottom half of its cells, so it is the glyph colour and the straw above is the background.
  const band = charroArt('bordado', 'zapata')[1]!.filter(run => run.text.includes('▄') && run.backgroundColor === '#d6b478')
  expect(band.map(run => run.color)).toEqual(['#006847', '#f0f0f0', '#ce1126'])
})

// The file's existing `contrast` helper. White band and gold dots on straw are told apart by hue
// (ratios 1.7 and 1.1), so only the bigote, the one face feature, gets a ratio floor.
test('contrast: the bigote reads on Claude orange', () => {
  expect(contrast('#462819', '#d77757')).toBeGreaterThanOrEqual(3)
})

test('charro: blank halves carry no background', () => {
  const crown = charroArt('bordado', 'zapata')[0]!.find(run => run.text === '▗███▖')
  expect(crown).toEqual({ text: '▗███▖', color: '#d6b478' })
})

test('charro settings: defaults, choices and typos', () => {
  expect(readSettings({})).toMatchObject({ sombrero: 'bordado', bigote: 'zapata' })
  expect(readSettings({ sombrero: 'ancho', bigote: 'caído' })).toMatchObject({ sombrero: 'ancho', bigote: 'caído' })
  expect(readSettings({ sombrero: 'ninguno', bigote: 'ninguno' })).toMatchObject({ sombrero: 'ninguno', bigote: 'ninguno' })
  expect(readSettings({ sombrero: 'big', bigote: 42 })).toMatchObject({ sombrero: 'bordado', bigote: 'zapata' })
})
