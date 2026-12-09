import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import { bubble } from './bubbles'
import { diagramColours } from './diagrams'
import { PANE_ID, applyChoice } from './chat-command'
import type { ChoiceKind } from './chat-command'
import { ASSISTANT_SHARE, USER_SHARE, bubbleWidth } from './layout'
import { BUBBLE_INSET, segmentsBody } from './rows'
import { splitSegments } from './segments'
import { lookOf } from './state'
import type { Context, On } from './state'
import { AUTO_BASE, AUTO_STYLE, BASE_NAMES, DEFAULT_THEME, STYLE_NAMES, THEME_NAMES, resolveBase } from './themes'
import { DEFAULT_WRITING, WRITING_DESIGNS } from './writing-frames'

// Shared state: the same plugin and key name the same value in every file.
const baseChoice = atom({ plugin: 'chisme', key: 'base' } as const, AUTO_BASE)
const detectedBase = atom({ plugin: 'chisme', key: 'detectedBase' } as const, 'dark' as 'dark' | 'light')
const bubbleStyle = atom({ plugin: 'chisme', key: 'style' } as const, AUTO_STYLE)
const isOff = atom({ plugin: 'chisme', key: 'isOff' } as const, false)
const theme = atom({ plugin: 'chisme', key: 'theme' } as const, DEFAULT_THEME)
const writing = atom({ plugin: 'chisme', key: 'writing' } as const, DEFAULT_WRITING as string)
const paneRow = atom({ plugin: 'chisme', key: 'paneRow' } as const, 0)

const SAMPLE_USER = 'Fix the CI job'
const SAMPLE_CLAUDE = 'Found it: **the lint stage**.'
const HINT = '↑↓ move  ←→ change  esc close'
const LABEL_COLUMNS = 8

/** One line of the pane: what it sets, and the values ←/→ walk through. */
type Row = { kind: ChoiceKind; label: string; values: readonly string[] }

const ROWS: readonly Row[] = [
  { kind: 'power', label: 'Chat', values: ['on', 'off'] },
  { kind: 'theme', label: 'Theme', values: THEME_NAMES },
  { kind: 'style', label: 'Style', values: [AUTO_STYLE, ...STYLE_NAMES] },
  { kind: 'base', label: 'Base', values: BASE_NAMES },
  { kind: 'writing', label: 'Typing', values: WRITING_DESIGNS },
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

/** The settings pane: a row per choice, and a sample drawn with the real bubbles. */
export function registerPane(on: On, context: Context) {
  on('ui.render', { component: 'Pane', requestId: PANE_ID, surface: 'terminal' }, async ($, e) => {
    const table = $.ui.resolve(e)
    const { Box, Button, Text } = table
    const selected = await read($, paneRow)
    const look = await lookOf($, context.settings)
    const columns = e.props.bodyColumns
    const shown = await Promise.all(ROWS.map(row => shownValue($, context, row.kind)))

    const sample = (text: string, label: string, speaker: typeof look.user, side: 'left' | 'right', share: number) => {
      const width = bubbleWidth(text, label, columns, share)

      return bubble(table, {
        look,
        speaker,
        label,
        name: label,
        width,
        side,
        chatWidth: columns,
        body: segmentsBody(table, splitSegments(text), look.codeBackground, width - BUBBLE_INSET, null, diagramColours(look)),
      })
    }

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
        <Text dimColor>{'─'.repeat(columns)}</Text>
        {sample(SAMPLE_USER, look.labels.user, look.user, look.userSide, USER_SHARE)}
        {sample(SAMPLE_CLAUDE, look.labels.claude, look.claude, 'left', ASSISTANT_SHARE)}
        <Button key="close" plain dimColor onPress={() => closePane($)}>
          {HINT}
        </Button>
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
