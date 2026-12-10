import { mock } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

export const USER = {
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

export const ASSISTANT = {
  plugin: 'chisme',
  component: 'AssistantMessage',
  requestId: 'msg-2',
  surface: 'terminal',
  viewport: { columns: 100, rows: 40 },
  props: { text: 'Found it: **the lint stage**.', isFirstOfReply: true },
} as const

// The engine's own rows, drawn in a terminal that shows links (`env`).
export const engineDraws = (
  on: Parameters<TestBody>[1],
  env: Readonly<Record<string, string>> = { TERM_PROGRAM: 'ghostty' },
) => {
  mock.env(on, env)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })
}

export const SPINNER = {
  plugin: 'chisme',
  component: 'Spinner',
  requestId: 'main',
  surface: 'terminal',
  props: { word: 'Baking', message: null, suffix: '…', mode: 'thinking' },
} as const

export const EDIT_OUTPUT = {
  filePath: '/Users/me/mod/hooks/register.tsx',
  structuredPatch: [
    { oldStart: 1, oldLines: 2, newStart: 1, newLines: 3, lines: [' a', '-b', '+c', '+d'] },
  ],
}

export const runChat = ($: Parameters<TestBody>[0], args: string) =>
  $.command.run({
    command: 'chisme',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 100 },
  })

// A hand-back as the engine frames it at prompt.submit: the report indented, then the closing tag.
export const HANDBACK_TEXT = [
  'Another Claude session sent a message:',
  '<agent-message from="a08c4850154c180d6">',
  '[Subagent hand-back] The text below is the final report of a subagent this session delegated to. The report follows:',
  '  Verdict: approve.',
  '  Two nits, both optional.',
  '</agent-message>',
  '',
  'That "other Claude session" is a subagent.',
].join('\n')

// The surfaces the session draws on: a terminal alone unless a test says otherwise.
export const drawsOn = (on: Parameters<TestBody>[1], surfaces: readonly ('terminal' | 'desktop' | 'mobile')[] = ['terminal']) =>
  on('session.surfaces', () => ({ value: surfaces }))

export const TABLE_REPLY = [
  'Tools:',
  '',
  '| Tool | Purpose | Notes |',
  '|---|:-:|--:|',
  '| Hammer | Drives **nails** into wood and other materials | Pick the `weight` |',
  '| Level | Checks a [surface](https://x.io) | Digital ones read angles |',
  '',
  'Done.',
].join('\n')

export const themeRow = (value: string) =>
  ({ key: 'theme', label: 'Theme', kind: 'choice', value, provider: { plugin: 'engine', tier: 'core' }, isLocked: false }) as const

export const startSession = ($: Parameters<TestBody>[0]) =>
  $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

export const claudeFill = async ($: Parameters<TestBody>[0]) => {
  const ui = await $.ui.mount(ASSISTANT)
  const boxes = await ui.findAll({ type: 'Box' })
  await ui.unmount()

  return boxes.find(box => box.props.backgroundColor !== undefined)?.props.backgroundColor
}

export const baseSession = (on: Parameters<TestBody>[1], stored: Record<string, unknown> = { theme: 'noir' }) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.store(on, stored)
  mock.clock(on, { now: 1_000_000 })
}

// WCAG 2.x relative luminance and contrast ratio of two #rrggbb colours.
export const luminance = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map(at => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255

    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })

  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export const contrast = (a: string, b: string): number => {
  const [high = 0, low = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x)

  return (high + 0.05) / (low + 0.05)
}

export const FLOW = 'graph LR\nA[Lint] --> B[Test]'

// The welcome logo's row, as the engine raises it.
export const WELCOME = {
  plugin: 'engine',
  surface: 'terminal',
  viewport: { columns: 100, rows: 40 },
  component: 'Welcome',
  requestId: 'site:welcome',
  props: { version: '2.1.340', model: 'Haiku 5.5', plan: 'Claude Team', cwd: '~/work' as string, agent: null as string | null, isLive: true as boolean },
} as const
