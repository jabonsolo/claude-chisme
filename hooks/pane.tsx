import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import { bubble } from './bubbles'
import { BIGOTES, DEFAULT_BIGOTE, DEFAULT_SOMBRERO, SOMBREROS, charroArt } from './charro'
import type { Bigote, Sombrero } from './charro'
import { PANE_ID, applyChoice } from './chat-command'
import type { ChoiceKind } from './chat-command'
import { diagramColours } from './diagrams'
import { ASSISTANT_SHARE, AVATAR_COLUMNS, USER_SHARE, bubbleWidth, chatColumns } from './layout'
import { roleOf } from './nicknames'
import { viaLabel } from './origins'
import { BUBBLE_INSET, activityLine, notification, segmentsBody } from './rows'
import { measureText, splitSegments } from './segments'
import type { Segment } from './segments'
import { lookOf } from './state'
import type { Context, On, Table } from './state'
import { charroCard } from './system'
import { AUTO_BASE, AUTO_STYLE, BASE_NAMES, DEFAULT_THEME, STYLE_NAMES, THEME_NAMES, resolveBase } from './themes'
import type { Look } from './themes'
import { WRITING } from './typing'
import { DEFAULT_WRITING, WRITING_DESIGNS, isWritingDesign, writingColumns } from './writing-frames'

// Shared state: the same plugin and key name the same value in every file.
const baseChoice = atom({ plugin: 'chisme', key: 'base' } as const, AUTO_BASE)
const detectedBase = atom({ plugin: 'chisme', key: 'detectedBase' } as const, 'dark' as 'dark' | 'light')
const bubbleStyle = atom({ plugin: 'chisme', key: 'style' } as const, AUTO_STYLE)
const isOff = atom({ plugin: 'chisme', key: 'isOff' } as const, false)
const theme = atom({ plugin: 'chisme', key: 'theme' } as const, DEFAULT_THEME)
const writing = atom({ plugin: 'chisme', key: 'writing' } as const, DEFAULT_WRITING as string)
const sombrero = atom({ plugin: 'chisme', key: 'sombrero' } as const, DEFAULT_SOMBRERO as Sombrero)
const bigote = atom({ plugin: 'chisme', key: 'bigote' } as const, DEFAULT_BIGOTE as Bigote)
const paneRow = atom({ plugin: 'chisme', key: 'paneRow' } as const, 0)

const SAMPLE_USER = 'Fix the CI job'
const SAMPLE_CLAUDE = [
  'Found it: **the lint stage**.',
  '',
  '```sh',
  'npm run lint -- --fix',
  '```',
  '',
  '| job  | status |',
  '| ---- | ------ |',
  '| lint | failed |',
  '| test | passed |',
  '',
  '```mermaid',
  'graph LR',
  'A[lint] -->|fix| B[test]',
  '```',
].join('\n')
// The sample subagent: one nickname for its bubble and its finish notice.
const SAMPLE_AGENT = { kind: 'Explore', task: 'Map the CI config' }
const SAMPLE_TOOL = '⚙ Read · .gitlab-ci.yml'
const SAMPLE_CHIP = '✎ .gitlab-ci.yml +2 −1'
// The info lines beside the sample logo.
const SAMPLE_WELCOME = { version: '', model: 'chisme', plan: '', cwd: 'sample chat', agent: null }
// The typing bubble's animation, as the typing bubble keys it: a click moves to the next design there too.
const WRITING_CLIENT = 'writing'
// Characters the sample typing bubble has written, for the designs that count them.
const SAMPLE_CHARS = 240
const HINT = '↑↓ move  ←→ change  esc close'
const LABEL_COLUMNS = 9

/** One line of the pane: what it sets, and the values ←/→ walk through. */
type Row = { kind: ChoiceKind; label: string; values: readonly string[] }

const ROWS: readonly Row[] = [
  { kind: 'power', label: 'Chat', values: ['on', 'off'] },
  { kind: 'theme', label: 'Theme', values: THEME_NAMES },
  { kind: 'style', label: 'Style', values: [AUTO_STYLE, ...STYLE_NAMES] },
  { kind: 'base', label: 'Base', values: BASE_NAMES },
  { kind: 'writing', label: 'Typing', values: WRITING_DESIGNS },
  { kind: 'sombrero', label: 'Sombrero', values: SOMBREROS },
  { kind: 'bigote', label: 'Bigote', values: BIGOTES },
]

/** The value a row holds now, as its subcommand names it. */
async function valueOf($: EngineInterface, kind: ChoiceKind): Promise<string> {
  if (kind === 'power') {
    return (await read($, isOff)) ? 'off' : 'on'
  }

  if (kind === 'theme') {
    return read($, theme)
  }

  if (kind === 'style') {
    return read($, bubbleStyle)
  }

  if (kind === 'base') {
    return read($, baseChoice)
  }

  if (kind === 'sombrero') {
    return read($, sombrero)
  }

  if (kind === 'bigote') {
    return read($, bigote)
  }

  return read($, writing)
}

/** The value as the pane shows it: an auto says what it resolved to. */
async function shownValue($: EngineInterface, context: Context, kind: ChoiceKind): Promise<string> {
  const value = await valueOf($, kind)

  if (kind === 'style' && value === AUTO_STYLE) {
    return `auto (${(await lookOf($, context.settings)).style})`
  }

  if (kind === 'base' && value === AUTO_BASE) {
    return `auto (${resolveBase(value, await read($, detectedBase))})`
  }

  return value
}

/** Moves a row's value `delta` places along its values, wrapping, through the subcommand's own path. */
async function step($: EngineInterface, context: Context, row: Row, delta: number): Promise<void> {
  const at = Math.max(0, row.values.indexOf(await valueOf($, row.kind)))
  const word = row.values[(at + delta + row.values.length) % row.values.length] ?? ''

  try {
    const result = await applyChoice($, context.settings, row.kind, word, 0)

    if (!result.isApplied) {
      $.ui.toast(`chisme: ${result.text}`)
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    $.ui.toast(`chisme: could not set ${row.label.toLowerCase()} (${reason}).`)
  }
}

const rowAt = (index: number): Row => ROWS[((index % ROWS.length) + ROWS.length) % ROWS.length] ?? ROWS[0]!

/** What a key asks of the pane: move the highlight, change the value, or close. */
export type PaneAction = { kind: 'move' | 'change'; delta: 1 | -1 } | { kind: 'close' }

/** The pane's action for a key, or null for a key it has no use for. */
export const paneAction = (key: string): PaneAction | null => {
  switch (key) {
    case 'up':
      return { kind: 'move', delta: -1 }
    case 'down':
      return { kind: 'move', delta: 1 }
    case 'left':
      return { kind: 'change', delta: -1 }
    case 'right':
    case 'return':
    case 'space':
    case ' ':
      return { kind: 'change', delta: 1 }
    case 'q':
    case 'escape':
      return { kind: 'close' }
    default:
      return null
  }
}

/** Moves the highlight `delta` rows, wrapping. */
async function moveRow($: EngineInterface, delta: number): Promise<void> {
  await update($, paneRow, index => (index + delta + ROWS.length) % ROWS.length)
}

async function closePane($: EngineInterface): Promise<void> {
  try {
    await $.ui.close({ id: PANE_ID })
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    $.ui.toast(`chisme: could not close the settings pane (${reason}).`)
  }
}

/** A sample message bubble: the speaker's colours, its text laid out as a reply's is. */
const sampleBubble = (
  table: Table,
  look: Look,
  args: { segments: Segment[]; label: string; speaker: Look['user']; side: 'left' | 'right'; share: number; columns: number },
) => {
  const { segments, label, speaker, side, share, columns } = args
  const width = bubbleWidth(measureText(segments), label, columns, share)

  return bubble(table, {
    look,
    speaker,
    label,
    name: label,
    width,
    side,
    chatWidth: columns,
    body: segmentsBody(table, segments, look.codeBackground, width - BUBBLE_INSET, null, diagramColours(look)),
  })
}

/** The typing bubble in the stored design, animated; the plain design is the spinner's word. */
const sampleTyping = (table: Table, look: Look, stored: string, columns: number) => {
  const design = isWritingDesign(stored) ? stored : DEFAULT_WRITING

  if (design === 'plain') {
    return (
      <table.Box paddingLeft={AVATAR_COLUMNS + 1}>
        <table.Text color={look.claude.color}>{`✻ ${WRITING}…`}</table.Text>
      </table.Box>
    )
  }

  const frameColumns = writingColumns(design, columns)

  return bubble(table, {
    look,
    speaker: look.claude,
    label: look.labels.claude,
    width: bubbleWidth('x'.repeat(frameColumns), look.labels.claude, columns, ASSISTANT_SHARE),
    side: 'left',
    chatWidth: columns,
    body: (
      <table.Client
        key={WRITING_CLIENT}
        module="./writing.tsx"
        props={{ design, color: look.claude.color, chars: SAMPLE_CHARS, columns: frameColumns }}
      />
    ),
  })
}

/**
 * The rows a turn's work draws: a file change's diff chip always, then where
 * tool rows are compact a tool call's line and a subagent's bubble.
 */
const sampleWork = (table: Table, look: Look, nickname: string, columns: number) => {
  const chip = notification(
    table,
    <table.Text wrap="truncate-end">
      <table.Text dimColor>{`› ${SAMPLE_CHIP}`}</table.Text>
    </table.Text>,
    look.toolColor,
    look.noticeFill,
  )

  if (look.toolRows !== 'compact') {
    return chip
  }

  const label = look.agentNicknames ? viaLabel(nickname, SAMPLE_AGENT.kind) : SAMPLE_AGENT.kind
  const text = `${SAMPLE_AGENT.task}  ✓ done`

  return (
    <table.Box flexDirection="column">
      {activityLine(table, SAMPLE_TOOL)}
      {chip}
      {bubble(table, {
        look,
        speaker: look.agent,
        label,
        width: bubbleWidth(text, label, columns, USER_SHARE),
        side: 'left',
        chatWidth: columns,
        body: <table.Text dimColor>{text}</table.Text>,
      })}
    </table.Box>
  )
}

/** A subagent's finish notice, nicknamed when nicknames are on. */
const sampleNotice = (table: Table, look: Look, nickname: string) => {
  const head = look.agentNicknames ? `${nickname} · ${SAMPLE_AGENT.task}` : `Agent "${SAMPLE_AGENT.task}"`

  return notification(
    table,
    <table.Text wrap="truncate-end">
      {`${look.agent.avatar} ${head}`}
      <table.Text dimColor> finished</table.Text>
    </table.Text>,
    look.noticeColor,
    look.noticeFill,
  )
}

/**
 * The settings pane: a row per choice, then a sample chat drawn with the real
 * rows, in a turn's order: the logo, your prompt, the turn's work, a subagent's
 * notice, the typing bubble, then Claude's reply with code, a table and a
 * Mermaid diagram.
 */
export function registerPane(on: On, context: Context) {
  on('ui.render', { component: 'Pane', requestId: PANE_ID, surface: 'terminal' }, async ($, e) => {
    const table = $.ui.resolve(e)
    const { Box, Button, Text } = table
    const selected = await read($, paneRow)
    const look = await lookOf($, context.settings)
    const columns = e.props.bodyColumns
    const shown = await Promise.all(ROWS.map(row => shownValue($, context, row.kind)))

    const nickname = roleOf(SAMPLE_AGENT.kind)
    // The sample's chat is as wide as the real one could be here: the pane, capped by maxWidth.
    const chatWidth = chatColumns(columns, look.maxWidth)
    const art = charroArt(await read($, sombrero), await read($, bigote))

    return (
      <Box flexDirection="column" width={columns}>
        {ROWS.map((row, index) => {
          const isSelected = index === selected
          const choose = async () => {
            await update($, paneRow, () => index)
          }

          return (
            <Box flexDirection="row">
              <Button key={`row-${row.kind}`} plain onPress={choose}>
                {`${isSelected ? '▸' : ' '} ${row.label.padEnd(LABEL_COLUMNS)}`}
              </Button>
              <Button key={`prev-${row.kind}`} plain onPress={() => step($, context, row, -1)}>
                ‹
              </Button>
              <Text weight={isSelected ? 'bold' : undefined}>{` ${shown[index]} `}</Text>
              <Button key={`next-${row.kind}`} plain onPress={() => step($, context, row, 1)}>
                ›
              </Button>
            </Box>
          )
        })}
        <Button key="close" plain dimColor onPress={() => closePane($)}>
          {HINT}
        </Button>
        <Text dimColor>{'─'.repeat(columns)}</Text>
        {charroCard(table, look, art, SAMPLE_WELCOME, columns)}
        {sampleBubble(table, look, {
          segments: splitSegments(SAMPLE_USER),
          label: look.labels.user,
          speaker: look.user,
          side: look.userSide,
          share: USER_SHARE,
          columns: chatWidth,
        })}
        {sampleWork(table, look, nickname, chatWidth)}
        {sampleNotice(table, look, nickname)}
        {sampleTyping(table, look, await read($, writing), chatWidth)}
        {sampleBubble(table, look, {
          segments: splitSegments(SAMPLE_CLAUDE),
          label: look.labels.claude,
          speaker: look.claude,
          side: 'left',
          share: ASSISTANT_SHARE,
          columns: chatWidth,
        })}
      </Box>
    )
  }).catch((_, e, next) => next(e))

  // Keys while the pane holds the keyboard; any other key goes on.
  on('ui.key', { component: 'Pane', requestId: PANE_ID }, async ($, e, next) => {
    const action = paneAction(e.key)

    if (action === null) {
      return next(e)
    }

    if (action.kind === 'move') {
      await moveRow($, action.delta)
    } else if (action.kind === 'change') {
      await step($, context, rowAt(await read($, paneRow)), action.delta)
    } else {
      await closePane($)
    }

    return {}
  }).catch((_, e, next) => next(e))
}
