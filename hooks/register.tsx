import { atom, read, update } from 'claude-code'
import type { Elements, Register, RenderChildren } from 'claude-code'

import { diffChip, diffStat } from './diffstat'
import { MAX_URL_LABEL, drawsLinks, linkify, shownText } from './links'
import { foldText, formatClock, formatDuration } from './format'
import {
  ASSISTANT_SHARE,
  AVATAR_COLUMNS,
  USER_SHARE,
  borderLabel,
  bubbleWidth,
  chatColumns,
} from './layout'
import { measureText, splitSegments } from './segments'
import type { Segment } from './segments'
import { readSettings } from './settings'
import type { Settings, Speaker } from './settings'
import { addStamp, isStamped, stampLabel } from './stamps'
import { groupSummary, toolSummary } from './summary'
import {
  DEFAULT_THEME,
  THEME_NAMES,
  isTheme,
  nextTheme,
  randomTheme,
  resolveLook,
  themeBlurb,
} from './themes'
import type { Look } from './themes'
import { callView, noticeParts, windowOf } from './window'
import type { CallView, Outcome } from './window'

const DEFAULT_COLUMNS = 80
// Rows drawn this soon after a (re)load are old turns: their end time is unknown.
const LOAD_SETTLE_MS = 5000
// File-changing calls draw as a diff chip; ctrl+o shows the diff itself.
const FILE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])
// Columns a bubble's border and padding take from its text.
const BUBBLE_INSET = 4
const AGENT_TOOLS = new Set(['Agent', 'Task'])
const USAGE = [
  'Usage: /chat [on|off]. With no argument it toggles the chat view.',
  '       /chat theme [<name>|next|random]. With no name it lists the themes.',
].join('\n')
// The store key the chosen theme is kept under, across sessions.
const THEME_KEY = 'theme'

const isOff = atom({ plugin: 'chat-bubbles', key: 'isOff' } as const, false)
const stamps = atom({ plugin: 'chat-bubbles', key: 'stamps' } as const, {})
// Folded rows the person opened with a click, by row id.
const opened = atom({ plugin: 'chat-bubbles', key: 'opened' } as const, [] as string[])
const MAX_OPENED = 200
// Where each opened output window is scrolled to, by window key.
const scrolled = atom({ plugin: 'chat-bubbles', key: 'scrolled' } as const, {} as Record<string, number>)
// Lines an output window shows at once; ▲ ▼ page through the rest.
const WINDOW_LINES = 10
// Columns the fold's indent, bar and window border take beside the output.
const WINDOW_INSET = 12
// The theme rows are drawn in; a write redraws every row that read it.
const theme = atom({ plugin: 'chat-bubbles', key: 'theme' } as const, DEFAULT_THEME)

/** A run of text in a folded line, in its own colour or the line's dim. */
type Part = { text: string; color?: string }

type Table = Elements['terminal']

type BubbleArgs = {
  look: Look
  speaker: Speaker
  label: string | null
  /** Drawn in the bottom border's right end: the turn's time. */
  footer?: string | null
  width: number
  side: 'left' | 'right'
  chatWidth: number
  body: RenderChildren
}

/**
 * A filled, bordered bubble. The speaker's avatar and name sit in its top
 * border: the Box API has no per-side border, and a bordered Box paints its
 * border over its own children, so the label is an absolute sibling drawn
 * after the bordered Box, on its top row just past the corner.
 */
const bubble = ({ Box, Text }: Table, args: BubbleArgs) => {
  const { look, speaker, label, footer = null, width, side, chatWidth, body } = args
  const gutter = <Box width={AVATAR_COLUMNS} flexShrink={0} />
  const card = (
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
        <Box
          position="absolute"
          bottom={0}
          left={Math.max(1, width - footer.length - 4)}
          height={1}
        >
          <Text dimColor>{` ${footer} `}</Text>
        </Box>
      )}
    </Box>
  )
  // A depth edge one row down and one cell out on the bubble's own side (left
  // for left bubbles, right for right ones), in the bubble's fill, so it reads
  // as a raised box. The wrapper is sized exactly, so the strips can't stretch.
  // A flat theme, or a bubble with no fill, keeps the room but draws no edge.
  const isRight = side === 'right'
  const hasEdge = look.isRaised && speaker.fill !== undefined
  const raised = (
    <Box
      flexDirection="column"
      width={width + 1}
      paddingLeft={isRight ? 0 : 1}
      paddingRight={isRight ? 1 : 0}
      paddingBottom={1}
      flexShrink={0}
    >
      {card}
      {hasEdge ? (
        <Box
          position="absolute"
          top={1}
          bottom={0}
          left={isRight ? width : 0}
          width={1}
          backgroundColor={speaker.fill}
        />
      ) : null}
      {hasEdge ? (
        <Box
          position="absolute"
          bottom={0}
          left={isRight ? 1 : 0}
          width={width}
          height={1}
          backgroundColor={speaker.fill}
        />
      ) : null}
    </Box>
  )

  // The right bubble's shadow takes the column the spacer used, so the card
  // itself stays where it was.
  return isRight ? (
    <Box flexDirection="row" justifyContent="flex-end" width={chatWidth}>
      {raised}
      {gutter}
    </Box>
  ) : (
    <Box flexDirection="row">
      {gutter}
      {raised}
    </Box>
  )
}

/**
 * A row that isn't anyone's message (a background task's notice, a slash
 * command's output), drawn like a notification: on the left, in line with the
 * bubbles, behind a bar in the agents' colour as tall as its text.
 */
const notification = (table: Table, body: RenderChildren, color: string) => (
  <table.Box flexDirection="row" paddingLeft={AVATAR_COLUMNS + 1}>
    <table.Box width={1} flexShrink={0} backgroundColor={color} />
    <table.Box flexDirection="column" paddingLeft={1} flexShrink={1}>
      {body}
    </table.Box>
  </table.Box>
)

/** Opens a folded row, or closes it again. */
const toggleOpen = (list: string[], rowId: string): string[] =>
  list.includes(rowId)
    ? list.filter(id => id !== rowId)
    : [...list, rowId].slice(-MAX_OPENED)

type Dollar = Parameters<typeof update>[0]

/** A line that opens and closes what's under it: `› text`, then `⌄ text`. */
const foldButton = ($: Dollar, table: Table, rowId: string, parts: Part[], isOpen: boolean) => (
  <table.Button
    key={`fold:${rowId}`}
    plain
    onPress={() => update($, opened, list => toggleOpen(list, rowId))}
  >
    <table.Text dimColor>{isOpen ? '⌄ ' : '› '}</table.Text>
    {parts.map(part =>
      part.color === undefined ? (
        <table.Text dimColor>{part.text}</table.Text>
      ) : (
        <table.Text color={part.color}>{part.text}</table.Text>
      ),
    )}
  </table.Button>
)

/**
 * A notification folded into one line. A click opens it, with `content`
 * under the line inside the notification, and closes it again.
 */
const foldedRow = (
  $: Dollar,
  table: Table,
  args: { rowId: string; parts: Part[]; color: string; isOpen: boolean; content: RenderChildren },
) => {
  const { rowId, parts, color, isOpen, content } = args
  const body = (
    <table.Box flexDirection="column">
      {foldButton($, table, rowId, parts, isOpen)}
      {isOpen ? content : null}
    </table.Box>
  )

  return notification(table, body, color)
}

/** One page of a call's body: plain lines, highlighted source, or a coloured diff. */
const windowBody = (table: Table, look: Look, view: CallView, lines: string[], offset: number) => {
  if (view.kind === 'source') {
    return (
      <table.Code
        source={lines.join('\n')}
        path={view.path ?? undefined}
        startLine={view.startLine + offset}
      />
    )
  }

  return lines.map(line => {
    const text = line === '' ? ' ' : line

    if (view.kind === 'diff' && line.startsWith('@@')) {
      return <table.Text dimColor wrap="truncate-end">{text}</table.Text>
    }

    if (view.kind === 'diff' && (line.startsWith('+') || line.startsWith('-'))) {
      const color = line.startsWith('+') ? look.diffAdded : look.diffRemoved

      return <table.Text color={color} wrap="truncate-end">{text}</table.Text>
    }

    return <table.Text wrap="truncate-end">{text}</table.Text>
  })
}

/**
 * A call in a small framed window: its command highlighted as shell, then its
 * body, `WINDOW_LINES` at a time. A transcript row can't scroll, so ▲ ▼ page
 * through a longer body.
 */
const outputWindow = (
  $: Dollar,
  table: Table,
  args: { look: Look; windowKey: string; view: CallView; offset: number; width: number },
) => {
  const { look, windowKey, view, width } = args
  const shown = windowOf(view.lines, args.offset, WINDOW_LINES)
  const isLong = shown.total > WINDOW_LINES
  const move = (by: number) =>
    update($, scrolled, held => ({
      ...held,
      [windowKey]: windowOf(view.lines, (held[windowKey] ?? 0) + by, WINDOW_LINES).offset,
    }))
  const last = shown.offset + shown.lines.length

  return (
    <table.Box flexDirection="column" width={width}>
      <table.Box
        flexDirection="column"
        borderStyle="round"
        borderDimColor
        paddingX={1}
        width={width}
      >
        {view.command === null ? null : (
          <table.Code source={`$ ${view.command}`} language="bash" />
        )}
        {windowBody(table, look, view, shown.lines, shown.offset)}
      </table.Box>
      {isLong ? (
        <table.Box flexDirection="row" gap={1} paddingLeft={2}>
          <table.Text dimColor>{`lines ${shown.offset + 1}–${last} of ${shown.total}`}</table.Text>
          <table.Button key={`up:${windowKey}`} plain onPress={() => move(-WINDOW_LINES)}>
            ▲
          </table.Button>
          <table.Button key={`down:${windowKey}`} plain onPress={() => move(WINDOW_LINES)}>
            ▼
          </table.Button>
        </table.Box>
      ) : null}
    </table.Box>
  )
}

type CallRef = {
  key: string
  tool: string
  input: unknown
  output: unknown
  outcome: Outcome
}

const OUTCOME_MARK = { ok: '✓', failed: '✗', interrupted: '⊘' } as const

const outcomeOf = (call: { isErrored: boolean; isInterrupted: boolean }): Outcome =>
  call.isInterrupted ? 'interrupted' : call.isErrored ? 'failed' : 'ok'

/** A compact activity row under Claude's bubbles: `⚙ Bash · npm test`. */
const activityLine = ({ Text }: Table, text: string) => (
  <Text dimColor wrap="truncate-end">
    {`  ${text}`}
  </Text>
)

/**
 * The longest a bare URL's text is drawn, or null to draw URLs whole: where
 * the terminal drops links, the whole URL is drawn after a cut label anyway.
 */
const urlLabelMax = (
  termProgram: string | undefined,
  forceHyperlink: string | undefined,
): number | null => (drawsLinks(termProgram, forceHyperlink) ? MAX_URL_LABEL : null)

/**
 * Markdown runs and fenced code, code highlighted and numbered on its own
 * background; bare URLs cut to `maxLabel`, or left whole when it is null.
 */
const segmentsBody = (
  { Box, Code, Markdown }: Table,
  segments: Segment[],
  codeBackground: string,
  textWidth: number,
  maxLabel: number | null,
) =>
  segments.map((segment, index) => {
    if (segment.kind === 'markdown') {
      const text =
        maxLabel === null ? segment.text : linkify(segment.text, Math.min(textWidth, maxLabel))

      return <Markdown text={text} />
    }

    const isFollowedByText = segments[index + 1]?.kind === 'markdown'

    return (
      <Box
        flexDirection="column"
        backgroundColor={codeBackground}
        paddingX={1}
        marginTop={index === 0 ? 0 : 1}
        marginBottom={isFollowedByText ? 1 : 0}
      >
        <Code
          source={segment.source}
          language={segment.language === '' ? undefined : segment.language}
          startLine={1}
        />
      </Box>
    )
  })

const asRecord = (input: unknown): Record<string, unknown> =>
  typeof input === 'object' && input !== null
    ? (input as Record<string, unknown>)
    : {}

/** What `/chat <args>` asks for. */
export type ChatCommand =
  | { kind: 'toggle'; isOff: boolean | null }
  | { kind: 'themes' }
  | { kind: 'theme'; name: string }
  | { kind: 'usage' }

export const parseChat = (args: string): ChatCommand => {
  const [word = '', name, ...rest] = args.trim().toLowerCase().split(/\s+/)

  if (word === '' || word === 'on' || word === 'off') {
    return { kind: 'toggle', isOff: word === '' ? null : word === 'off' }
  }

  if ((word === 'theme' || word === 'themes') && rest.length === 0) {
    return name === undefined ? { kind: 'themes' } : { kind: 'theme', name }
  }

  return { kind: 'usage' }
}

/** The theme list /chat theme prints, the current one marked. */
export const themeList = (current: string): string =>
  [
    'Themes (/chat theme <name>, next or random):',
    '',
    ...THEME_NAMES.map(name =>
      name === current
        ? `- **${name}** (current): ${themeBlurb(name)}`
        : `- ${name}: ${themeBlurb(name)}`,
    ),
  ].join('\n')

/** The theme a `/chat theme <word>` lands on, or null for an unknown word. */
export const pickTheme = (word: string, current: string, roll: number): string | null => {
  if (word === 'next') {
    return nextTheme(current)
  }

  if (word === 'random') {
    return randomTheme(current, roll)
  }

  return isTheme(word) ? word : null
}

/** The look to draw with now: /config's layout in the chosen theme. */
const lookOf = async ($: Dollar, settings: Settings): Promise<Look> =>
  resolveLook(await read($, theme), settings)

export const register: Register = (on, options) => {
  const settings = readSettings(options)
  // Module state: a reload starts these over, which only drops footer times.
  const doneAt = new Map<string, number>()
  let loadedAt: number | undefined

  on('session.start', async ($, e, next) => {
    loadedAt = await $.clock.now()
    await $.command.register({
      name: 'chat',
      description: 'Chat bubble view on or off, or its theme: /chat [on|off|theme <name>]',
      argumentHint: '[on|off|theme <name>|theme next|theme random]',
    })

    // The theme chosen in an earlier session; one set here already wins.
    const stored = await $.store.get(THEME_KEY)

    if (isTheme(stored) && (await read($, theme)) === DEFAULT_THEME) {
      await update($, theme, () => stored)
    }

    return next(e)
  })

  // The newest reply bubble drawn: the one a turn's end time goes on. Rows
  // seen before (a scroll, a redraw) don't count; a reload starts over.
  const seenRows = new Set<string>()
  let lastTextRow: string | undefined

  on('turn.complete', async ($, e, next) => {
    const rowId = lastTextRow

    if (e.agentId === undefined && rowId !== undefined) {
      const endedAt = await $.clock.now()
      await update($, stamps, held => addStamp(held, rowId, endedAt, e.durationMs), {
        lasts: 'transcript',
      })
      lastTextRow = undefined
    }

    return next(e)
  })

  on('command.run', { command: 'chat' }, async ($, e) => {
    const wanted = parseChat(e.args)

    if (wanted.kind === 'usage') {
      return { text: USAGE }
    }

    if (wanted.kind === 'themes') {
      return { text: themeList(await read($, theme)) }
    }

    if (wanted.kind === 'theme') {
      const current = await read($, theme)
      const chosen = pickTheme(wanted.name, current, Math.random())

      if (chosen === null) {
        return { text: `No theme "${wanted.name}".\n\n${themeList(current)}` }
      }

      await update($, theme, () => chosen)
      await $.store.set(THEME_KEY, chosen)

      return { text: `Theme: ${chosen}. ${themeBlurb(chosen)}.` }
    }

    const wasOff = await read($, isOff)
    const willBeOff = wanted.isOff ?? !wasOff
    await update($, isOff, () => willBeOff)

    return { text: willBeOff ? 'Chat view off.' : 'Chat view on.' }
  })

  on(
    'ui.render',
    { component: 'UserMessage', surface: 'terminal' },
    async ($, e, next) => {
      const kind = e.props.origin.kind
      const from = e.props.from
      const isOwnPrompt = kind === 'composer'
      const isNotice = kind === 'task-notification'

      if ((!isOwnPrompt && !isNotice && from === undefined) || e.props.isExpanded) {
        return next(e)
      }

      if (await read($, isOff)) {
        return next(e)
      }

      // A subagent's hand-back is Claude's own bookkeeping, not the conversation.
      if (kind === 'peer') {
        const { Box } = $.ui.resolve(e)

        return <Box />
      }

      const table = $.ui.resolve(e)
      const look = await lookOf($, settings)
      const chatWidth = chatColumns(e.viewport?.columns, look.maxWidth)

      if (isNotice) {
        const headline = e.props.text.trim().split('\n')[0] ?? ''

        if (headline === '') {
          return next(e)
        }

        const { head, tail, isFailure } = noticeParts(headline)
        const line = (
          <table.Text wrap="truncate-end">
            {head}
            {isFailure ? (
              <table.Text color={look.warnColor}>{tail}</table.Text>
            ) : (
              <table.Text dimColor>{tail}</table.Text>
            )}
          </table.Text>
        )

        return notification(table, line, look.noticeColor)
      }

      const speaker = isOwnPrompt ? look.user : look.agent
      const label = isOwnPrompt ? look.labels.user : (from?.name ?? look.labels.agent)
      const side = isOwnPrompt ? look.userSide : 'left'
      const folded = foldText(e.props.text, look.foldLines)
      const width = bubbleWidth(folded.text, label, chatWidth, USER_SHARE)
      const body = [
        <table.Text maxLines={look.foldLines > 0 ? look.foldLines : undefined}>
          {folded.text}
        </table.Text>,
        folded.hiddenLines > 0 ? (
          <table.Text dimColor>
            … +{folded.hiddenLines} lines (ctrl+o to see all)
          </table.Text>
        ) : null,
      ]

      return bubble(table, { look, speaker, label, width, side, chatWidth, body })
    },
  ).catch((_, e, next) => next(e))

  on(
    'ui.render',
    { component: 'AssistantMessage', surface: 'terminal' },
    async ($, e, next) => {
      if (!seenRows.has(e.requestId)) {
        seenRows.add(e.requestId)
        lastTextRow = e.requestId
      }

      if (await read($, isOff)) {
        return next(e)
      }

      const table = $.ui.resolve(e)

      const look = await lookOf($, settings)
      const chatWidth = chatColumns(e.viewport?.columns, look.maxWidth)
      const segments = splitSegments(e.props.text)
      const stamp = (await read($, stamps))[e.requestId]
      const footer = stamp === undefined ? null : stampLabel(stamp)
      // The border must hold the label at its left and the time at its right.
      const borderText = footer === null ? look.labels.claude : `${look.labels.claude}   ${footer}`
      const maxLabel = urlLabelMax(await $.env.get('TERM_PROGRAM'), await $.env.get('FORCE_HYPERLINK'))
      const measured = measureText(segments)
      const width = bubbleWidth(
        maxLabel === null ? measured : shownText(measured, maxLabel),
        borderText,
        chatWidth,
        ASSISTANT_SHARE,
      )
      const body = segmentsBody(
        table,
        segments,
        look.codeBackground,
        width - BUBBLE_INSET,
        maxLabel,
      )

      return bubble(table, {
        look,
        speaker: look.claude,
        label: e.props.isFirstOfReply ? look.labels.claude : null,
        footer,
        width,
        side: 'left',
        chatWidth,
        body,
      })
    },
  ).catch((_, e, next) => next(e))

  on(
    'ui.render',
    { component: 'TurnDuration', surface: 'terminal' },
    async ($, e, next) => {
      if (e.props.isExpanded || e.props.waitingFor !== undefined) {
        return next(e)
      }

      if (await read($, isOff)) {
        return next(e)
      }

      const { Box, Text } = $.ui.resolve(e)

      // The turn's time is in its last bubble's border: no row of its own.
      if (isStamped(await read($, stamps), e.props.durationMs)) {
        return <Box />
      }

      const now = await $.clock.now()
      const isLive = loadedAt !== undefined && now - loadedAt > LOAD_SETTLE_MS

      if (!doneAt.has(e.requestId) && isLive) {
        doneAt.set(e.requestId, now)
      }

      const at = doneAt.get(e.requestId)

      // An old turn's end time is unknown here: its length alone.
      const time = at === undefined ? '' : `${formatClock(at)} · `

      return (
        <Box paddingLeft={AVATAR_COLUMNS + 1}>
          <Text dimColor>
            {time}
            {formatDuration(e.props.durationMs)}
          </Text>
        </Box>
      )
    },
  ).catch((_, e, next) => next(e))

  on(
    'ui.render',
    { component: 'Spinner', surface: 'terminal' },
    async ($, e, next) => {
      if (e.props.message !== null || (await read($, isOff))) {
        return next(e)
      }

      const isWorking = e.props.mode === 'tool-use' || e.props.mode === 'tool-input'
      const { spinner } = await lookOf($, settings)
      const message = isWorking ? spinner.working : spinner.typing

      return next({ ...e, props: { ...e.props, message } })
    },
  ).catch((_, e, next) => next(e))

  on(
    'ui.render',
    { component: 'ToolUse', surface: 'terminal' },
    async ($, e, next) => {
      const { isExpanded, isRunning, isErrored, isInterrupted } = e.props
      const isPlain = !isExpanded && !isRunning && !isErrored && !isInterrupted

      if (isExpanded || isRunning || (await read($, isOff))) {
        return next(e)
      }

      if (!isPlain) {
        const table = $.ui.resolve(e)
        const look = await lookOf($, settings)
        const room = (e.viewport?.columns ?? DEFAULT_COLUMNS) - e.props.tool.length - 24
        const summary = toolSummary(e.props.input, room)
        const outcome = isInterrupted ? 'interrupted' : 'failed'

        const chatWidth = chatColumns(e.viewport?.columns, look.maxWidth)

        return foldedRow($, table, {
          rowId: e.requestId,
          parts: [
            { text: `${e.props.tool}${summary === '' ? '' : ` · ${summary}`} · ` },
            { text: outcome, color: look.warnColor },
          ],
          color: look.toolColor,
          isOpen: (await read($, opened)).includes(e.requestId),
          content: outputWindow($, table, {
            look,
            windowKey: e.requestId,
            view: callView(e.props.tool, e.props.input, e.props.output, outcome),
            offset: (await read($, scrolled))[e.requestId] ?? 0,
            width: chatWidth - WINDOW_INSET,
          }),
        })
      }

      const table = $.ui.resolve(e)

      const look = await lookOf($, settings)
      const chatWidth = chatColumns(e.viewport?.columns, look.maxWidth)
      const stat = FILE_TOOLS.has(e.props.tool) ? diffStat(e.props.input, e.props.output) : null

      // A file change: its diff chip, folded; a click opens the diff.
      if (stat !== null) {
        return foldedRow($, table, {
          rowId: e.requestId,
          parts: [{ text: diffChip(stat) }],
          color: look.toolColor,
          isOpen: (await read($, opened)).includes(e.requestId),
          content: outputWindow($, table, {
            look,
            windowKey: e.requestId,
            view: callView(e.props.tool, e.props.input, e.props.output, 'ok'),
            offset: (await read($, scrolled))[e.requestId] ?? 0,
            width: chatWidth - WINDOW_INSET,
          }),
        })
      }

      if (look.toolRows === 'hidden') {
        return <table.Box />
      }

      if (AGENT_TOOLS.has(e.props.tool)) {
        const input = asRecord(e.props.input)
        const kind = typeof input.subagent_type === 'string' ? input.subagent_type : look.labels.agent
        const task = typeof input.description === 'string' ? input.description : ''
        const text = task === '' ? '✓ done' : `${task}  ✓ done`

        return bubble(table, {
          look,
          speaker: look.agent,
          label: kind,
          width: bubbleWidth(text, kind, chatWidth, USER_SHARE),
          side: 'left',
          chatWidth,
          body: <table.Text dimColor>{text}</table.Text>,
        })
      }

      const room = (e.viewport?.columns ?? DEFAULT_COLUMNS) - e.props.tool.length - 8
      const summary = toolSummary(e.props.input, room)

      return activityLine(
        table,
        `⚙ ${e.props.tool}${summary === '' ? '' : ` · ${summary}`}`,
      )
    },
  ).catch((_, e, next) => next(e))

  on(
    'ui.render',
    { component: 'ToolResult', surface: 'terminal' },
    async ($, e, next) => {
      if (e.props.isExpanded || e.props.isErrored || (await read($, isOff))) {
        return next(e)
      }

      const { Box } = $.ui.resolve(e)

      return <Box />
    },
  ).catch((_, e, next) => next(e))

  on(
    'ui.render',
    { component: 'ToolGroup', surface: 'terminal' },
    async ($, e, next) => {
      const { isActive, isExpanded, isCallsOnly, calls } = e.props

      if (isActive || isExpanded || calls.length === 0 || (await read($, isOff))) {
        return next(e)
      }

      const table = $.ui.resolve(e)

      const look = await lookOf($, settings)
      const failed = calls.filter(call => call.isErrored || call.isInterrupted).length

      // A run with a failed or denied call, or rows beside its calls (a hook's,
      // a memory's): one folded notification line.
      if (isCallsOnly !== true || failed > 0) {
        const tools = groupSummary(calls.map(call => call.tool))
        const openRows = await read($, opened)
        const offsets = await read($, scrolled)
        const chatWidth = chatColumns(e.viewport?.columns, look.maxWidth)
        const room = chatWidth - WINDOW_INSET - 12
        const views: CallRef[] = calls.map((call, index) => ({
          key: `${e.requestId}:${call.tool_use_id ?? index}`,
          tool: call.tool,
          input: call.input,
          output: call.output,
          outcome: outcomeOf(call),
        }))
        // One line per call, each opening its own output window.
        const content = views.map(view => {
          const summary = toolSummary(view.input, room - view.tool.length)
          const isOpen = openRows.includes(view.key)
          const parts: Part[] = [
            {
              text: OUTCOME_MARK[view.outcome],
              color: view.outcome === 'ok' ? undefined : look.warnColor,
            },
            { text: ` ${view.tool}${summary === '' ? '' : ` · ${summary}`}` },
          ]

          return (
            <table.Box flexDirection="column" paddingLeft={2}>
              {foldButton($, table, view.key, parts, isOpen)}
              {isOpen
                ? outputWindow($, table, {
                    look,
                    windowKey: view.key,
                    view: callView(view.tool, view.input, view.output, view.outcome),
                    offset: offsets[view.key] ?? 0,
                    width: chatWidth - WINDOW_INSET - 2,
                  })
                : null}
            </table.Box>
          )
        })

        return foldedRow($, table, {
          rowId: e.requestId,
          parts:
            failed > 0
              ? [{ text: `${tools} · ` }, { text: `${failed} not run or failed`, color: look.warnColor }]
              : [{ text: tools }],
          color: look.toolColor,
          isOpen: openRows.includes(e.requestId),
          content,
        })
      }

      if (look.toolRows === 'hidden') {
        return <table.Box />
      }

      return activityLine(table, `⚙ ${groupSummary(calls.map(call => call.tool))}`)
    },
  ).catch((_, e, next) => next(e))

  on(
    'ui.render',
    { component: 'CommandOutput', surface: 'terminal' },
    async ($, e, next) => {
      const text = e.props.text.trim()

      if (e.props.isErrored || text === '' || (await read($, isOff))) {
        return next(e)
      }

      const table = $.ui.resolve(e)

      const look = await lookOf($, settings)

      const body = (
        <table.Box flexDirection="column">
          {segmentsBody(
            table,
            splitSegments(text),
            look.codeBackground,
            chatColumns(e.viewport?.columns, look.maxWidth) - WINDOW_INSET,
            urlLabelMax(await $.env.get('TERM_PROGRAM'), await $.env.get('FORCE_HYPERLINK')),
          )}
        </table.Box>
      )

      return notification(table, body, look.noticeColor)
    },
  ).catch((_, e, next) => next(e))
}
