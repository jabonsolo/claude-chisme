import { expect, mock, test } from 'claude-code/testing'

import { readSettings } from './settings'
import { USER, ASSISTANT, engineDraws, HANDBACK_TEXT, FLOW } from './test-kit'
import { resolveLook } from './themes'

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
  const fill = resolveLook('classic', readSettings({})).noticeFill
  expect(await ui.find({ type: 'Text', text: /^▎/ })).toBeTruthy()
  expect(boxes.some(box => box.props.backgroundColor === fill)).toBe(true)
  expect(boxes.some(box => box.props.backgroundColor === '#7a8494')).toBe(false)
  expect(await ui.find({ type: 'Text', text: /engine/ })).toBeFalsy()
  await ui.unmount()
})

test('a task notification keeps its line truncated on a narrow terminal', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount({
    ...USER,
    viewport: { columns: 40, rows: 40 },
    props: {
      ...USER.props,
      text: `Background command "${'npm test '.repeat(20)}" completed`,
      origin: { kind: 'task-notification' },
    },
  })

  expect((await ui.find({ type: 'Text', text: /Background/ }))?.props.wrap).toBe('truncate-end')
  await ui.unmount()
})

const noticeProps = (text: string, task: { id?: string; toolUseId?: string; status?: 'completed' | 'failed' }) => ({
  ...USER,
  props: { ...USER.props, text, origin: { kind: 'task-notification' as const }, task },
})

test('a subagent finish notice names its nickname', async ($, on) => {
  engineDraws(on)
  on('tool.call', () => ({ result: { text: 'done' } }))
  await $.tool.call({ tool: 'Agent', tool_use_id: 'toolu_nick', subagent_type: 'Explore', description: 'x', prompt: 'x' })
  const ui = await $.ui.mount(noticeProps('Agent "Answer 2+2" finished', { id: 'a08c4850154c180d6', toolUseId: 'toolu_nick', status: 'completed' }))

  expect((await ui.find({ type: 'Text', text: /Answer 2\+2/ }))?.text).toBe(`◆ The Snoop · Answer 2+2 finished`)
  await ui.unmount()
})

test('a subagent notice with no call id is nicknamed from its task id', async ($, on) => {
  engineDraws(on)
  on('tool.call', () => ({ result: { text: 'done' } }))
  await $.tool.call({ tool: 'Agent', tool_use_id: 'a08c4850154c180d6', subagent_type: 'Explore', description: 'x', prompt: 'x' })
  const ui = await $.ui.mount(noticeProps('Agent "Answer 2+2" finished', { id: 'a08c4850154c180d6', status: 'completed' }))

  expect((await ui.find({ type: 'Text', text: /Answer 2\+2/ }))?.text).toBe(`◆ The Snoop · Answer 2+2 finished`)
  await ui.unmount()
})

test('a failed subagent notice keeps its warning tail', async ($, on) => {
  engineDraws(on)
  on('tool.call', () => ({ result: { text: 'done' } }))
  await $.tool.call({ tool: 'Agent', tool_use_id: 'toolu_nick', subagent_type: 'Explore', description: 'x', prompt: 'x' })
  const ui = await $.ui.mount(noticeProps('Agent "Answer 2+2" failed', { id: 'a08c4850154c180d6', toolUseId: 'toolu_nick', status: 'failed' }))

  expect((await ui.find({ type: 'Text', text: /Answer 2\+2/ }))?.text).toBe(`◆ The Snoop · Answer 2+2 failed`)
  const tail = await ui.find({ type: 'Text', text: /^ failed$/ })
  expect(tail?.props.color).toBe(resolveLook('classic', readSettings({})).warnColor)
  await ui.unmount()
})

test('a stopped subagent notice keeps its warning tail', async ($, on) => {
  engineDraws(on)
  on('tool.call', () => ({ result: { text: 'done' } }))
  await $.tool.call({ tool: 'Agent', tool_use_id: 'toolu_nick', subagent_type: 'Explore', description: 'x', prompt: 'x' })
  const ui = await $.ui.mount(noticeProps('Agent "Answer 2+2" was stopped', { id: 'a08c4850154c180d6', toolUseId: 'toolu_nick' }))

  expect((await ui.find({ type: 'Text', text: /Answer 2\+2/ }))?.text).toBe(`◆ The Snoop · Answer 2+2 was stopped`)
  const tail = await ui.find({ type: 'Text', text: /^ was stopped$/ })
  expect(tail?.props.color).toBe(resolveLook('classic', readSettings({})).warnColor)
  await ui.unmount()
})

test('a status word inside the description keeps the nickname', async ($, on) => {
  engineDraws(on)
  on('tool.call', () => ({ result: { text: 'done' } }))
  await $.tool.call({ tool: 'Agent', tool_use_id: 'toolu_nick', subagent_type: 'Explore', description: 'x', prompt: 'x' })
  const ui = await $.ui.mount(noticeProps('Agent "Fix finished tests" finished', { id: 'a08c4850154c180d6', toolUseId: 'toolu_nick', status: 'completed' }))

  expect((await ui.find({ type: 'Text', text: /Fix finished tests/ }))?.text).toBe(`◆ The Snoop · Fix finished tests finished`)
  await ui.unmount()
})

test('a notice for an unrecorded call is The Rando', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(noticeProps('Agent "Answer 2+2" finished', { id: 'a08c4850154c180d6', status: 'completed' }))

  expect((await ui.find({ type: 'Text', text: /Answer 2\+2/ }))?.text).toBe('◆ The Rando · Answer 2+2 finished')
  await ui.unmount()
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

  expect((await ui.find({ type: 'Text', text: /Answer 2\+2/ }))?.text).toBe('◆ Agent "Answer 2+2" finished')
  await ui.unmount()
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
  const fill = resolveLook('classic', readSettings({})).noticeFill
  expect(boxes.some(box => box.props.backgroundColor === fill)).toBe(true)
  await ui.unmount()

  const long = await $.ui.mount({
    ...COMMAND_OUTPUT,
    props: { ...COMMAND_OUTPUT.props, text: 'Closed.\n\n```\none\ntwo\n```' },
  })
  const bar = (await long.findAll({ type: 'Box' })).find(box => box.props.position === 'absolute')
  expect(bar?.props).toMatchObject({ position: 'absolute', top: 0, bottom: 0, overflow: 'hidden', width: 1 })
  await long.unmount()

  for (const props of [{ text: '  ' }, { isErrored: true }]) {
    const kept = await $.ui.mount({
      ...COMMAND_OUTPUT,
      props: { ...COMMAND_OUTPUT.props, ...props },
    })
    expect(await kept.find({ type: 'Text', text: /engine/ })).toBeTruthy()
    await kept.unmount()
  }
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

test('a prompt you sent keeps its bubble when a resume replays it unstamped', async ($, on) => {
  engineDraws(on)
  on('prompt.submit', ($, e) => ({ text: e.text }))
  await $.prompt.submit({ text: 'fix the  CI job', wait: false, origin: { kind: 'composer' } })
  const stored = { ...USER.props, origin: { kind: 'unclassified' } } as const

  const resumed = await $.ui.mount({ ...USER, props: stored })
  expect(await resumed.find({ type: 'Text', text: /You $/ })).toBeTruthy()
  await resumed.unmount()

  // An idle notice or a teammate block naming no sender has the same shape.
  const notice = await $.ui.mount({ ...USER, requestId: 'msg-7', props: { ...stored, text: 'teammate idle' } })
  expect(await notice.find({ type: 'Text', text: 'engine' })).toBeTruthy()
  await notice.unmount()
})

test('a phone prompt replayed by a resume keeps its remote label', async ($, on) => {
  engineDraws(on)
  on('prompt.submit', ($, e) => ({ text: e.text }))
  await $.prompt.submit({ text: 'phone test', wait: false, origin: { kind: 'bridge' } })

  const ui = await $.ui.mount({ ...USER, props: { ...USER.props, text: 'phone test', origin: { kind: 'unclassified' } } })
  expect(await ui.find({ type: 'Text', text: /You · remote $/ })).toBeTruthy()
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

test('in a terminal that drops links a URL is drawn whole', async ($, on) => {
  engineDraws(on, { TERM_PROGRAM: 'herdr' })
  const url = `https://docs.gitlab.com/ee/ci/yaml/index.html#${'a'.repeat(60)}`
  const ui = await $.ui.mount({ ...ASSISTANT, viewport: { columns: 300, rows: 40 }, props: { text: `See ${url}`, isFirstOfReply: true } })

  expect(String((await ui.find({ type: 'Markdown' }))?.props.text)).toBe(`See ${url}`)
  await ui.unmount()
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

test('an agent notice draws the agent avatar', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(noticeProps('Agent "Map the CI config" finished', { id: 'a1', status: 'completed' }))

  expect((await ui.find({ type: 'Text', text: /Map the CI config/ }))?.text).toBe('◆ The Rando · Map the CI config finished')
  await ui.unmount()
})

test('with nicknames off the agent notice keeps its avatar', { options: { agentNicknames: 'off' } }, async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(noticeProps('Agent "Map the CI config" finished', { id: 'a1', status: 'completed' }))

  expect((await ui.find({ type: 'Text', text: /Map the CI config/ }))?.text).toBe('◆ Agent "Map the CI config" finished')
  await ui.unmount()
})

test('a background command notice has no avatar', async ($, on) => {
  engineDraws(on)
  const ui = await $.ui.mount(noticeProps('Background command "npm test" completed', { status: 'completed' }))

  expect((await ui.find({ type: 'Text', text: /npm test/ }))?.text).toBe('Background command "npm test" completed')
  await ui.unmount()
})
