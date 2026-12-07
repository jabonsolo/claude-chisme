import type { Elements, RenderChildren } from 'claude-code'

import { AVATAR_COLUMNS, borderLabel } from './layout'
import type { Speaker } from './settings'
import type { Look } from './themes'

type Table = Elements['terminal']

export type BubbleArgs = {
  look: Look
  speaker: Speaker
  /** The name shown at the top, or null for a reply's later parts. */
  label: string | null
  /** The speaker's name even where it isn't shown: a log lines text up after it. */
  name?: string
  /** The turn's time, on its last bubble. */
  footer?: string | null
  width: number
  side: 'left' | 'right'
  chatWidth: number
  body: RenderChildren
}

// Rows a drop shadow's side strip can reach; a strip clips to its bubble.
const SHADOW_ROWS = 400
const SHADE = '░'

/** A log's name column: `<nick>` as written, any other name followed by a colon. */
export const logName = (avatar: string, name: string): string =>
  `${avatar} ${name.startsWith('<') ? name : `${name}:`}`

/** Puts a bubble on its side of the chat, the avatar gutter on the outside. */
const seat = ({ Box }: Table, args: BubbleArgs, inner: RenderChildren) => {
  const gutter = <Box width={AVATAR_COLUMNS} flexShrink={0} />

  return args.side === 'right' ? (
    <Box flexDirection="row" justifyContent="flex-end" width={args.chatWidth}>
      {inner}
      {gutter}
    </Box>
  ) : (
    <Box flexDirection="row">
      {gutter}
      {inner}
    </Box>
  )
}

/**
 * A bordered card. The speaker's avatar and name sit in its top border: the
 * Box API has no per-side border, and a bordered Box paints its border over
 * its own children, so label and footer are absolute siblings drawn after it.
 */
const framed = ({ Box, Text }: Table, args: BubbleArgs) => {
  const { look, speaker, label, footer = null, width, body } = args

  return (
    <Box flexDirection="column" width={width} flexShrink={0}>
      <Box
        flexDirection="column"
        width={width}
        borderStyle={look.border}
        borderColor={speaker.color}
        backgroundColor={speaker.fill}
        paddingX={1}
      >
        {body}
      </Box>
      {label === null ? null : (
        <Box position="absolute" top={0} left={1} height={1}>
          <Text color={speaker.color} weight="bold">
            {borderLabel(speaker.avatar, label, width)}
          </Text>
        </Box>
      )}
      {footer === null ? null : (
        <Box position="absolute" bottom={0} left={Math.max(1, width - footer.length - 4)} height={1}>
          <Text dimColor>{` ${footer} `}</Text>
        </Box>
      )}
    </Box>
  )
}

/**
 * card, tail and shadow: the framed card in a wrapper one column wider and one
 * row taller, sized exactly, whose spare cells hold what each draws there.
 */
const framedBubble = (table: Table, args: BubbleArgs) => {
  const { Box, Text } = table
  const { look, speaker, width, side } = args
  const isRight = side === 'right'
  // A shadow falls down and right whichever side the bubble sits on.
  const spareRight = look.style === 'shadow' || isRight
  const extras = (() => {
    if (look.style === 'shadow') {
      return [
        <Box position="absolute" top={1} bottom={0} left={width} width={1} overflow="hidden">
          <Text color={speaker.color} dimColor>
            {Array(SHADOW_ROWS).fill(SHADE).join('\n')}
          </Text>
        </Box>,
        <Box position="absolute" bottom={0} left={1} width={width} height={1}>
          <Text color={speaker.color} dimColor>
            {SHADE.repeat(width)}
          </Text>
        </Box>,
      ]
    }

    // The tail hangs under the corner nearest the speaker's avatar.
    if (look.style === 'tail') {
      return [
        <Box position="absolute" bottom={0} left={isRight ? width - 2 : 2} width={1} height={1}>
          <Text color={speaker.color}>{isRight ? '◥' : '◤'}</Text>
        </Box>,
      ]
    }

    // card: a depth edge one row down and one cell out on the bubble's own
    // side, in its fill, so it reads as raised. A flat theme, or a bubble
    // with no fill, keeps the room but draws no edge.
    if (!look.isRaised || speaker.fill === undefined) {
      return []
    }

    return [
      <Box
        position="absolute"
        top={1}
        bottom={0}
        left={isRight ? width : 0}
        width={1}
        backgroundColor={speaker.fill}
      />,
      <Box
        position="absolute"
        bottom={0}
        left={isRight ? 1 : 0}
        width={width}
        height={1}
        backgroundColor={speaker.fill}
      />,
    ]
  })()

  return seat(
    table,
    args,
    <Box
      flexDirection="column"
      width={width + 1}
      paddingLeft={spareRight ? 0 : 1}
      paddingRight={spareRight ? 1 : 0}
      paddingBottom={1}
      flexShrink={0}
    >
      {framed(table, args)}
      {extras}
    </Box>,
  )
}

/**
 * pill: no border, a filled block with half-block caps one cell in from each
 * side, so its corners read as rounded. The name is its first line.
 */
const pillBubble = (table: Table, args: BubbleArgs) => {
  const { Box, Text } = table
  const { look, speaker, label, footer = null, width, body } = args
  const fill = speaker.fill ?? look.codeBackground
  const cap = (glyph: string) => (
    <Box paddingLeft={1} height={1}>
      <Text color={fill}>{glyph.repeat(Math.max(0, width - 2))}</Text>
    </Box>
  )

  return seat(
    table,
    args,
    <Box flexDirection="column" width={width} flexShrink={0} paddingBottom={1}>
      {cap('▄')}
      <Box flexDirection="column" width={width} backgroundColor={fill} paddingX={2}>
        {label === null ? null : (
          <Text color={speaker.color} weight="bold" wrap="truncate-end">
            {`${speaker.avatar} ${label}`}
          </Text>
        )}
        {body}
        {footer === null ? null : (
          <Box flexDirection="row" justifyContent="flex-end">
            <Text dimColor>{footer}</Text>
          </Box>
        )}
      </Box>
      {cap('▀')}
    </Box>,
  )
}

/** bar: a bar in the speaker's colour beside a bold name line and the text. */
const barBubble = (table: Table, args: BubbleArgs) => {
  const { Box, Text } = table
  const { speaker, label, footer = null, width, side, body } = args
  const isRight = side === 'right'
  const bar = <Box width={1} flexShrink={0} backgroundColor={speaker.color} />
  const column = (
    <Box
      flexDirection="column"
      width={width - 2}
      paddingLeft={isRight ? 0 : 1}
      paddingRight={isRight ? 1 : 0}
      alignItems={isRight ? 'flex-end' : 'flex-start'}
    >
      {label === null ? null : (
        <Text color={speaker.color} weight="bold" wrap="truncate-end">
          {`${speaker.avatar} ${label}`}
        </Text>
      )}
      <Box flexDirection="column" width={width - 3}>
        {body}
      </Box>
      {footer === null ? null : <Text dimColor>{footer}</Text>}
    </Box>
  )

  return seat(
    table,
    args,
    <Box flexDirection="row" flexShrink={0} paddingBottom={1}>
      {isRight ? column : bar}
      {isRight ? bar : column}
    </Box>,
  )
}

/**
 * log: an IRC line, the name in its colour and the text after it, later
 * lines under the text. Every speaker on the left, no gap between lines.
 */
const logLine = (table: Table, args: BubbleArgs) => {
  const { Box, Text } = table
  const { speaker, label, name, footer = null, chatWidth, body } = args
  const nameText = logName(speaker.avatar, label ?? name ?? '')
  const nameColumns = Array.from(nameText).length + 1

  return (
    <Box flexDirection="row" paddingLeft={AVATAR_COLUMNS} width={chatWidth}>
      <Box width={nameColumns} flexShrink={0}>
        {label === null ? null : (
          <Text color={speaker.color} weight="bold">
            {nameText}
          </Text>
        )}
      </Box>
      <Box flexDirection="column" flexShrink={1}>
        {body}
        {footer === null ? null : <Text dimColor>{`[${footer}]`}</Text>}
      </Box>
    </Box>
  )
}

/** A message drawn in the look's style. */
export const bubble = (table: Table, args: BubbleArgs) => {
  switch (args.look.style) {
    case 'pill':
      return pillBubble(table, args)
    case 'bar':
      return barBubble(table, args)
    case 'log':
      return logLine(table, args)
    default:
      return framedBubble(table, args)
  }
}
