import { atom, read } from 'claude-code'
import type { RenderChildren } from 'claude-code'

import { DEFAULT_BIGOTE, DEFAULT_SOMBRERO, artWidth, charroArt } from './charro'
import type { ArtRun, Bigote, Sombrero } from './charro'
import { bubble } from './bubbles'
import { ASSISTANT_SHARE, AVATAR_COLUMNS, chatColumns } from './layout'
import { BUBBLE_INSET } from './rows'
import { lookOf } from './state'
import type { Context, On, Table } from './state'
import type { BorderStyle, Look } from './themes'

// Shared state: the same plugin and key name the same value in every file.
const isOff = atom({ plugin: 'chisme', key: 'isOff' } as const, false)
const sombrero = atom({ plugin: 'chisme', key: 'sombrero' } as const, DEFAULT_SOMBRERO as Sombrero)
const bigote = atom({ plugin: 'chisme', key: 'bigote' } as const, DEFAULT_BIGOTE as Bigote)

// Columns the pill's caps and spaces take around its text.
const PILL_INSET = 4

/** What Claude says above its question dialog. */
export const questionLine = (questions: readonly unknown[]): string =>
  questions.length > 1 ? `${questions.length} questions for you, below:` : 'A question for you, below:'

/** The pill's text: the engine's hint without its parentheses. */
export const pillText = (hint: string): string => hint.trim().replace(/^\((.*)\)$/, '$1')

/** A small filled pill: half-block caps around dim text. */
const pill = ({ Text }: Table, text: string, look: Look) => (
  <Text wrap="truncate-end">
    <Text color={look.codeBackground}>▐</Text>
    <Text backgroundColor={look.codeBackground} dimColor>
      {` ${text} `}
    </Text>
    <Text color={look.codeBackground}>▌</Text>
  </Text>
)

// Corners and edges per border style: top-left, top-right, bottom-left, bottom-right, across, down.
const EDGES: Record<BorderStyle, [string, string, string, string, string, string]> = {
  round: ['╭', '╮', '╰', '╯', '─', '│'],
  single: ['┌', '┐', '└', '┘', '─', '│'],
  double: ['╔', '╗', '╚', '╝', '═', '║'],
  bold: ['┏', '┓', '┗', '┛', '━', '┃'],
  classic: ['+', '+', '+', '+', '-', '|'],
  dashed: ['╭', '╮', '╰', '╯', '╌', '╎'],
}

const cut = (text: string, width: number): string => {
  const chars = Array.from(text.trim().replace(/\s+/g, ' '))

  return chars.length > width ? `${chars.slice(0, Math.max(0, width - 1)).join('')}…` : chars.join('')
}

/**
 * The bubble Claude speaks from above a prompt the engine keeps, drawn as
 * lines of text: a prompt's tree takes no width or overlay, so the border
 * and the name in it are characters. It hugs its text up to `maxInner`.
 */
export const promptBubbleLines = (
  name: string,
  lines: readonly string[],
  maxInner: number,
  border: BorderStyle,
): { top: string; rows: string[]; bottom: string; edge: string } => {
  const [topLeft, topRight, bottomLeft, bottomRight, across, down] = EDGES[border]
  const label = cut(name, maxInner)
  const rows = lines.map(line => cut(line, maxInner))
  const inner = Math.max(Array.from(label).length, ...rows.map(row => Array.from(row).length))

  return {
    top: `${topLeft}${label} ${across.repeat(inner + 1 - Array.from(label).length)}${topRight}`,
    rows: rows.map(row => `${row}${' '.repeat(inner - Array.from(row).length)}`),
    bottom: `${bottomLeft}${across.repeat(inner + 2)}${bottomRight}`,
    edge: down,
  }
}

const promptBubble = (
  { Box, Text }: Table,
  look: Look,
  chatWidth: number,
  line: string,
  detail: string | undefined,
) => {
  const hasDetail = detail !== undefined && detail.trim() !== ''
  const maxInner = Math.max(12, Math.floor((chatWidth - AVATAR_COLUMNS) * ASSISTANT_SHARE) - BUBBLE_INSET)
  const drawn = promptBubbleLines(
    `${look.claude.avatar} ${look.labels.claude}`,
    hasDetail ? [line, detail] : [line],
    maxInner,
    look.border,
  )
  const color = look.claude.color

  return (
    <Box flexDirection="column" paddingLeft={AVATAR_COLUMNS + 1}>
      <Text color={color}>{drawn.top}</Text>
      {drawn.rows.map((row, index) => (
        <Text>
          <Text color={color}>{`${drawn.edge} `}</Text>
          <Text dimColor={index > 0}>{row}</Text>
          <Text color={color}>{` ${drawn.edge}`}</Text>
        </Text>
      ))}
      <Text color={color}>{drawn.bottom}</Text>
    </Box>
  )
}

/**
 * The welcome logo in a Claude card, its name in the top border. The engine
 * draws its logo under no Box with a width, so the card hugs it: a row lays
 * the card out at the logo's own width.
 */
const logoCard = ({ Box, Text }: Table, look: Look, logo: RenderChildren) => (
  <Box flexDirection="row" paddingLeft={AVATAR_COLUMNS + 1}>
    <Box flexDirection="column" flexShrink={0}>
      <Box
        flexDirection="column"
        borderStyle={look.border}
        borderColor={look.claude.color}
        backgroundColor={look.claude.fill}
        paddingX={1}
      >
        {logo}
      </Box>
      <Box position="absolute" top={0} left={1} height={1}>
        <Text color={look.claude.color} weight="bold">{`${look.claude.avatar} ${look.labels.claude} `}</Text>
      </Box>
    </Box>
  </Box>
)

// Columns the card takes beside the logo: its left padding, border and inner padding.
const CARD_INSET = 7
// Columns between the art and the info lines.
const LOGO_GAP = 3
// Columns the info lines need before the art is worth drawing.
const INFO_MIN_COLUMNS = 12
// Rows of Claude himself: the info lines sit beside them, under the hat.
const CLAUDE_ROWS = 3

/** What the info lines beside the logo say; an empty version draws the name alone. */
export type WelcomeProps = { version: string; model: string; plan: string; cwd: string; agent: string | null }

/** The info lines' texts: name and version, model and plan, then agent and folder. */
const infoLines = (props: WelcomeProps) => {
  const version = props.version === '' ? '' : ` v${props.version}`

  return {
    version,
    nameLine: `Claude Code${version}`,
    modelLine: [props.model, props.plan].filter((part) => part !== '').join(' · '),
    placeLine: [props.agent === null ? '' : `@${props.agent}`, props.cwd].filter((part) => part !== '').join(' · '),
  }
}

/** Columns the info lines take: their widest, cut to the room left. */
const infoWidth = (props: WelcomeProps, room: number): number => {
  const { nameLine, modelLine, placeLine } = infoLines(props)

  return Math.min(room, Math.max(...[nameLine, modelLine, placeLine].map((line) => Array.from(line).length)))
}

/** The info lines beside the logo, as the engine writes them. */
const welcomeInfo = ({ Box, Text }: Table, props: WelcomeProps, hatRows: number, room: number) => {
  const { version, modelLine, placeLine } = infoLines(props)

  // A fixed width keeps the card hugging its lines; the room left cuts a longer line.
  return (
    <Box flexDirection="column" flexShrink={0} width={infoWidth(props, room)} marginTop={hatRows}>
      <Text wrap="truncate-end">
        <Text weight="bold">Claude Code</Text>
        {version === '' ? null : <Text dimColor>{version}</Text>}
      </Text>
      {modelLine === '' ? null : <Text dimColor wrap="truncate-end">{modelLine}</Text>}
      {placeLine === '' ? null : <Text dimColor wrap="truncate-end">{placeLine}</Text>}
    </Box>
  )
}

/**
 * The charro logo in its card, the info lines beside the art, or null where
 * `columns` cannot hold the art and a few columns of lines.
 */
export const charroCard = (table: Table, look: Look, art: ArtRun[][], props: WelcomeProps, columns: number) => {
  if (columns < CARD_INSET + artWidth(art) + LOGO_GAP + INFO_MIN_COLUMNS) {
    return null
  }

  const { Box, Text } = table
  const room = columns - CARD_INSET - artWidth(art) - LOGO_GAP
  const logo = (
    <Box flexDirection="row">
      <Box flexDirection="column" flexShrink={0}>
        {art.map((row) => (
          <Text>
            {row.map((run) => (
              <Text color={run.color} backgroundColor={run.backgroundColor}>{run.text}</Text>
            ))}
          </Text>
        ))}
      </Box>
      <Box width={LOGO_GAP} flexShrink={0} />
      {welcomeInfo(table, props, art.length - CLAUDE_ROWS, room)}
    </Box>
  )

  // A log has no box to hold the art: it keeps the plain card.
  if (look.style === 'log') {
    return logoCard(table, look, logo)
  }

  return bubble(table, {
    look,
    speaker: look.claude,
    label: look.labels.claude,
    width: artWidth(art) + LOGO_GAP + infoWidth(props, room) + BUBBLE_INSET,
    side: 'left',
    chatWidth: chatColumns(columns, look.maxWidth),
    body: logo,
  })
}

/** The rows around the chat: the logo, the question dialog, progress hints and status notices. */
export function registerSystem(on: On, { settings }: Context) {
  // The AskUserQuestion dialog: Claude's bubble above it, the questions drawn by the engine.
  on('ui.render', { component: 'AskUserQuestion', surface: 'terminal' }, async ($, e, next) => {
    if (await read($, isOff)) {
      return next(e)
    }

    const table = $.ui.resolve(e)
    const look = await lookOf($, settings)

    return (
      <table.Box flexDirection="column">
        {promptBubble(table, look, chatColumns(e.viewport?.columns, look.maxWidth), questionLine(e.props.questions), undefined)}
        {await next(e)}
      </table.Box>
    )
  }).catch((_, e, next) => next(e))

  // The run-in-background hint under a running call, as a small pill.
  on('ui.render', { component: 'ToolProgress', surface: 'terminal' }, async ($, e, next) => {
    if (e.props.kind !== 'background_hint' || e.props.hint.trim() === '' || (await read($, isOff))) {
      return next(e)
    }

    const table = $.ui.resolve(e)
    const look = await lookOf($, settings)

    return (
      <table.Box paddingLeft={AVATAR_COLUMNS + 1}>{pill(table, pillText(e.props.hint), look)}</table.Box>
    )
  }).catch((_, e, next) => next(e))

  // The welcome logo, kept, in a Claude card: the chat's header.
  on('ui.render', { component: 'Welcome', surface: 'terminal' }, async ($, e, next) => {
    if (await read($, isOff)) {
      return next(e)
    }

    const table = $.ui.resolve(e)
    const look = await lookOf($, settings)
    const engineLogo = async () => logoCard(table, look, await next(e))

    const hat = await read($, sombrero)
    const moustache = await read($, bigote)

    if (hat === 'ninguno' && moustache === 'ninguno') {
      return engineLogo()
    }

    const columns = e.viewport?.columns
    const card = columns === undefined ? null : charroCard(table, look, charroArt(hat, moustache), e.props, columns)

    return card ?? engineLogo()
  }).catch((_, e, next) => next(e))

  // A status line under the logo, as a centred pill: the chat's "today" divider.
  on('ui.render', { component: 'InfoNotice', surface: 'terminal' }, async ($, e, next) => {
    if (e.props.text.trim() === '' || (await read($, isOff))) {
      return next(e)
    }

    const table = $.ui.resolve(e)
    const look = await lookOf($, settings)
    const chatWidth = chatColumns(e.viewport?.columns, look.maxWidth)
    const text = e.props.command === null ? e.props.text : `${e.props.text} ${e.props.command}`
    const chars = Array.from(text.trim())
    const room = Math.max(1, chatWidth - PILL_INSET)
    const shown = chars.length > room ? `${chars.slice(0, room - 1).join('')}…` : chars.join('')

    return (
      <table.Box width={chatWidth} justifyContent="center">
        {pill(table, shown, look)}
      </table.Box>
    )
  }).catch((_, e, next) => next(e))
}
