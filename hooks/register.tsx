import { atom, read, update } from 'claude-code'
import type { Elements, Register, RenderChildren } from 'claude-code'

import { diffChip, diffStat } from './diffstat'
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
import { readSettings } from './settings'
import type { Speaker } from './settings'
import { addStamp, isStamped, stampLabel } from './stamps'
import { groupSummary, toolSummary } from './summary'

const USER_LABEL = 'You'
const ASSISTANT_LABEL = 'Claude'
const AGENT_LABEL = 'Agent'
const DEFAULT_COLUMNS = 80
// Rows drawn this soon after a (re)load are old turns: their end time is unknown.
const LOAD_SETTLE_MS = 5000
// File-changing calls draw as a diff chip; ctrl+o shows the diff itself.
const FILE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])
const AGENT_TOOLS = new Set(['Agent', 'Task'])
const USAGE = 'Usage: /chat [on|off]. With no argument it toggles the chat view.'

const isOff = atom({ plugin: 'chat-bubbles', key: 'isOff' } as const, false)
const stamps = atom({ plugin: 'chat-bubbles', key: 'stamps' } as const, {})
// Folded rows the person opened with a click, by row id.
const opened = atom({ plugin: 'chat-bubbles', key: 'opened' } as const, [] as string[])
const MAX_OPENED = 200
// The bar of a folded row whose calls failed or were denied.
const FAILED_COLOR = 'error'

type Table = Elements['terminal']

type BubbleArgs = {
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
  const { speaker, label, footer = null, width, side, chatWidth, body } = args
  const gutter = <Box width={AVATAR_COLUMNS} flexShrink={0} />
  const card = (
    <Box flexDirection="column" width={width} flexShrink={0}>
      <Box
        flexDirection="column"
        width={width}
        borderStyle="round"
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
  const isRight = side === 'right'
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
      <Box
        position="absolute"
        top={1}
        bottom={0}
        left={isRight ? width : 0}
        width={1}
        backgroundColor={speaker.fill}
      />
      <Box
        position="absolute"
        bottom={0}
        left={isRight ? 1 : 0}
        width={width}
        height={1}
        backgroundColor={speaker.fill}
      />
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

/**
 * A notification that folds the engine's row into one line, `› text`. A click
 * opens it (`⌄ text`) with the engine's row under it, and closes it again.
 */
const foldedRow = (
  $: Parameters<typeof update>[0],
  table: Table,
  args: { rowId: string; text: string; color: string; isOpen: boolean; full: RenderChildren },
) => {
  const { rowId, text, color, isOpen, full } = args
  const header = (
    <table.Button
      key={`fold:${rowId}`}
      plain
      dimColor
      onPress={() => update($, opened, list => toggleOpen(list, rowId))}
    >
      {`${isOpen ? '⌄' : '›'} ${text}`}
    </table.Button>
  )

  return (
    <table.Box flexDirection="column">
      {notification(table, header, color)}
      {isOpen ? full : null}
    </table.Box>
  )
}

/** A compact activity row under Claude's bubbles: `⚙ Bash · npm test`. */
const activityLine = ({ Text }: Table, text: string) => (
  <Text dimColor wrap="truncate-end">
    {`  ${text}`}
  </Text>
)

const asRecord = (input: unknown): Record<string, unknown> =>
  typeof input === 'object' && input !== null
    ? (input as Record<string, unknown>)
    : {}

const parseToggle = (args: string): boolean | 'usage' | null => {
  const word = args.trim().toLowerCase()

  if (word === '') {
    return null
  }

  if (word === 'on' || word === 'off') {
    return word === 'off'
  }

  return 'usage'
}

export const register: Register = (on, options) => {
  const settings = readSettings(options)
  // Module state: a reload starts these over, which only drops footer times.
  const doneAt = new Map<string, number>()
  let loadedAt: number | undefined

  on('session.start', async ($, e, next) => {
    loadedAt = await $.clock.now()
    await $.command.register({
      name: 'chat',
      description: 'Turn the chat bubble view on or off: /chat [on|off]',
    })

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
    const wanted = parseToggle(e.args)

    if (wanted === 'usage') {
      return { text: USAGE }
    }

    const wasOff = await read($, isOff)
    const willBeOff = wanted ?? !wasOff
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

      const table = $.ui.resolve(e)
      const chatWidth = chatColumns(e.viewport?.columns, settings.maxWidth)

      if (isNotice) {
        const headline = e.props.text.trim().split('\n')[0] ?? ''

        if (headline === '') {
          return next(e)
        }

        const line = (
          <table.Text dimColor wrap="truncate-end">
            {headline}
          </table.Text>
        )

        return notification(table, line, settings.agent.color)
      }

      const speaker = isOwnPrompt ? settings.user : settings.agent
      const label = isOwnPrompt ? USER_LABEL : (from?.name ?? AGENT_LABEL)
      const side = isOwnPrompt ? settings.userSide : 'left'
      const folded = foldText(e.props.text, settings.foldLines)
      const width = bubbleWidth(folded.text, label, chatWidth, USER_SHARE)
      const body = [
        <table.Text maxLines={settings.foldLines > 0 ? settings.foldLines : undefined}>
          {folded.text}
        </table.Text>,
        folded.hiddenLines > 0 ? (
          <table.Text dimColor>
            … +{folded.hiddenLines} lines (ctrl+o to see all)
          </table.Text>
        ) : null,
      ]

      return bubble(table, { speaker, label, width, side, chatWidth, body })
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
      const { Box, Code, Markdown } = table
      const chatWidth = chatColumns(e.viewport?.columns, settings.maxWidth)
      const segments = splitSegments(e.props.text)
      const stamp = (await read($, stamps))[e.requestId]
      const footer = stamp === undefined ? null : stampLabel(stamp)
      // The border must hold the label at its left and the time at its right.
      const borderText = footer === null ? ASSISTANT_LABEL : `${ASSISTANT_LABEL}   ${footer}`
      const width = bubbleWidth(
        measureText(segments),
        borderText,
        chatWidth,
        ASSISTANT_SHARE,
      )
      const body = segments.map((segment, index) => {
        if (segment.kind === 'markdown') {
          return <Markdown text={segment.text} />
        }

        const isFollowedByText = segments[index + 1]?.kind === 'markdown'

        return (
          <Box
            flexDirection="column"
            backgroundColor={settings.codeBackground}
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

      return bubble(table, {
        speaker: settings.claude,
        label: e.props.isFirstOfReply ? ASSISTANT_LABEL : null,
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
      const message = isWorking ? 'Claude is working' : 'Claude is typing'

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
        const room = (e.viewport?.columns ?? DEFAULT_COLUMNS) - e.props.tool.length - 24
        const summary = toolSummary(e.props.input, room)
        const outcome = isInterrupted ? 'interrupted' : 'failed'

        return foldedRow($, table, {
          rowId: e.requestId,
          text: `${e.props.tool}${summary === '' ? '' : ` · ${summary}`} · ${outcome}`,
          color: FAILED_COLOR,
          isOpen: (await read($, opened)).includes(e.requestId),
          full: await next(e),
        })
      }

      const table = $.ui.resolve(e)
      const chatWidth = chatColumns(e.viewport?.columns, settings.maxWidth)

      if (settings.toolRows === 'hidden') {
        return <table.Box />
      }

      if (AGENT_TOOLS.has(e.props.tool)) {
        const input = asRecord(e.props.input)
        const kind = typeof input.subagent_type === 'string' ? input.subagent_type : AGENT_LABEL
        const task = typeof input.description === 'string' ? input.description : ''
        const text = task === '' ? '✓ done' : `${task}  ✓ done`

        return bubble(table, {
          speaker: settings.agent,
          label: kind,
          width: bubbleWidth(text, kind, chatWidth, USER_SHARE),
          side: 'left',
          chatWidth,
          body: <table.Text dimColor>{text}</table.Text>,
        })
      }

      if (FILE_TOOLS.has(e.props.tool)) {
        const stat = diffStat(e.props.input, e.props.output)

        if (stat !== null) {
          return activityLine(table, diffChip(stat))
        }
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
      const failed = calls.filter(call => call.isErrored || call.isInterrupted).length

      // A run with a failed or denied call, or rows beside its calls (a hook's,
      // a memory's): one folded notification line.
      if (isCallsOnly !== true || failed > 0) {
        const tools = groupSummary(calls.map(call => call.tool))

        return foldedRow($, table, {
          rowId: e.requestId,
          text: failed > 0 ? `${tools} · ${failed} not run or failed` : tools,
          color: failed > 0 ? FAILED_COLOR : settings.agent.color,
          isOpen: (await read($, opened)).includes(e.requestId),
          full: await next(e),
        })
      }

      if (settings.toolRows === 'hidden') {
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

      return notification(table, <table.Markdown text={text} />, settings.agent.color)
    },
  ).catch((_, e, next) => next(e))
}
