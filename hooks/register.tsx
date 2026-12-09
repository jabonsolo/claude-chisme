import { atom, read, update } from 'claude-code'
import type { Elements, Register, RenderChildren } from 'claude-code'

import { bubble } from './bubbles'
import { diffChip, diffStat } from './diffstat'
import { MAX_URL_LABEL, drawsLinks, linkify, shownText } from './links'
import { foldText, formatClock, formatDuration } from './format'
import { holdText } from './hold'
import {
  DEFAULT_WRITING,
  WRITING_DESIGNS,
  isWritingDesign,
  nextWriting,
  writingBlurb,
  writingColumns,
} from './writing-frames'
import type { WritingDesign } from './writing-frames'
import {
  ASSISTANT_SHARE,
  AVATAR_COLUMNS,
  USER_SHARE,
  bubbleWidth,
  chatColumns,
} from './layout'
import { measureText, splitSegments } from './segments'
import type { Segment } from './segments'
import { readSettings } from './settings'
import type { Settings } from './settings'
import { addStamp, isStamped, stampLabel } from './stamps'
import { groupSummary, toolSummary } from './summary'
import {
  AUTO_STYLE,
  DEFAULT_THEME,
  STYLE_NAMES,
  THEME_NAMES,
  isStyle,
  isTheme,
  nextOf,
  nextTheme,
  randomOf,
  randomTheme,
  resolveLook,
  styleBlurb,
  themeBlurb,
  themeStyle,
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
  '       /chat style [<name>|auto|next|random]. With no name it lists the bubble styles.',
  '       /chat writing [<name>|next]. With no name it lists the typing bubble designs.',
].join('\n')
// The store keys the chosen theme, bubble style and typing design are kept under, across sessions.
const THEME_KEY = 'theme'
const STYLE_KEY = 'style'
const WRITING_KEY = 'writing'
// What the plain design's spinner says while a reply is written; the spinner adds `…`.
export const WRITING = 'writing'
// The typing bubble's animation: its key in the drawing, and its count step.
const WRITING_CLIENT = 'writing'
const COUNT_STEP = 40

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
// The bubble style, or auto for the theme's own.
const bubbleStyle = atom({ plugin: 'chat-bubbles', key: 'style' } as const, AUTO_STYLE)
// The typing bubble's design, and how much of the reply it has seen written.
const writing = atom({ plugin: 'chat-bubbles', key: 'writing' } as const, DEFAULT_WRITING as string)
const written = atom({ plugin: 'chat-bubbles', key: 'written' } as const, 0)

/** Counts a reply's text as it streams, writing the count every COUNT_STEP characters. */
async function* counted<C extends { kind: string; text?: string }, R>(
  stream: AsyncIterator<C, R>,
  onCount: (chars: number) => Promise<void>,
): AsyncGenerator<C, R> {
  let chars = 0
  let told = 0

  for (;;) {
    const step = await stream.next()

    if (step.done === true) {
      return step.value
    }

    if (step.value.kind === 'text') {
      chars += step.value.text?.length ?? 0

      if (chars - told >= COUNT_STEP) {
        told = chars
        await onCount(chars)
      }
    }

    yield step.value
  }
}

/** A run of text in a folded line, in its own colour or the line's dim. */
type Part = { text: string; color?: string }

type Table = Elements['terminal']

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
  | { kind: 'styles' }
  | { kind: 'style'; name: string }
  | { kind: 'writings' }
  | { kind: 'writing'; name: string }
  | { kind: 'usage' }

export const parseChat = (args: string): ChatCommand => {
  const [word = '', name, ...rest] = args.trim().toLowerCase().split(/\s+/)

  if (word === '' || word === 'on' || word === 'off') {
    return { kind: 'toggle', isOff: word === '' ? null : word === 'off' }
  }

  if ((word === 'theme' || word === 'themes') && rest.length === 0) {
    return name === undefined ? { kind: 'themes' } : { kind: 'theme', name }
  }

  if ((word === 'style' || word === 'styles') && rest.length === 0) {
    return name === undefined ? { kind: 'styles' } : { kind: 'style', name }
  }

  if (word === 'writing' && rest.length === 0) {
    return name === undefined ? { kind: 'writings' } : { kind: 'writing', name }
  }

  return { kind: 'usage' }
}

/** The list /chat writing prints, the current design marked. */
export const writingList = (current: string): string =>
  [
    'Typing bubble designs (/chat writing <name> or next; a click on the bubble moves to the next):',
    '',
    ...WRITING_DESIGNS.map(name =>
      name === current
        ? `- **${name}** (current): ${writingBlurb(name)}`
        : `- ${name}: ${writingBlurb(name)}`,
    ),
  ].join('\n')

/** The design a `/chat writing <word>` lands on, or null for an unknown word. */
export const pickWriting = (word: string, current: string): WritingDesign | null => {
  if (word === 'next') {
    return nextWriting(isWritingDesign(current) ? current : DEFAULT_WRITING)
  }

  return isWritingDesign(word) ? word : null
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

/** The style list /chat style prints: the chosen one marked, auto saying what it gives. */
export const styleList = (chosen: string, themeName: string): string =>
  [
    'Bubble styles (/chat style <name>, auto, next or random):',
    '',
    chosen === AUTO_STYLE
      ? `- **auto** (current): the theme's own, ${themeStyle(themeName)} for ${themeName}`
      : `- auto: the theme's own, ${themeStyle(themeName)} for ${themeName}`,
    ...STYLE_NAMES.map(name =>
      name === chosen
        ? `- **${name}** (current): ${styleBlurb(name)}`
        : `- ${name}: ${styleBlurb(name)}`,
    ),
  ].join('\n')

/** The style a `/chat style <word>` lands on, or null for an unknown word. */
export const pickStyle = (word: string, current: string, roll: number): string | null => {
  const names = [AUTO_STYLE, ...STYLE_NAMES]

  if (word === 'next') {
    return nextOf(names, current)
  }

  if (word === 'random') {
    return randomOf(STYLE_NAMES, current, roll)
  }

  return word === AUTO_STYLE || isStyle(word) ? word : null
}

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
  resolveLook(await read($, theme), settings, await read($, bubbleStyle))

export const register: Register = (on, options) => {
  const settings = readSettings(options)
  // Module state: a reload starts these over, which only drops footer times.
  const doneAt = new Map<string, number>()
  let loadedAt: number | undefined

  on('session.start', async ($, e, next) => {
    loadedAt = await $.clock.now()
    await $.command.register({
      name: 'chat',
      description: 'Chat bubble view on or off, its theme or bubble style: /chat [on|off|theme|style]',
      argumentHint: '[on|off|theme <name|next|random>|style <name|auto|next|random>]',
    })

    // The theme chosen in an earlier session; one set here already wins.
    const stored = await $.store.get(THEME_KEY)

    if (isTheme(stored) && (await read($, theme)) === DEFAULT_THEME) {
      await update($, theme, () => stored)
    }

    const storedStyle = await $.store.get(STYLE_KEY)

    if (isStyle(storedStyle) && (await read($, bubbleStyle)) === AUTO_STYLE) {
      await update($, bubbleStyle, () => storedStyle)
    }

    const storedWriting = await $.store.get(WRITING_KEY)

    if (isWritingDesign(storedWriting) && (await read($, writing)) === DEFAULT_WRITING) {
      await update($, writing, () => storedWriting)
    }

    return next(e)
  })

  // A click on the typing bubble moves to the next design.
  on('ui.message', async ($, e, next) => {
    if (e.element !== WRITING_CLIENT) {
      return next(e)
    }

    const current = await read($, writing)
    const chosen = nextWriting(isWritingDesign(current) ? current : DEFAULT_WRITING)
    await update($, writing, () => chosen)
    await $.store.set(WRITING_KEY, chosen)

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

  // The main reply's text reaches the transcript a whole block at a time, so
  // it draws straight into its bubble instead of streaming raw first.
  on('turn.step', async function* ($, e, next) {
    const stream = next(e)

    if (e.agentId !== undefined || (await read($, isOff))) {
      return yield* stream
    }

    await update($, written, () => 0)

    return yield* holdText(counted(stream, async chars => {
      await update($, written, () => chars)
    }))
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
      const look = await lookOf($, settings)

      return { text: `Theme: ${chosen}. ${themeBlurb(chosen)}; ${look.style} bubbles.` }
    }

    if (wanted.kind === 'styles') {
      return { text: styleList(await read($, bubbleStyle), await read($, theme)) }
    }

    if (wanted.kind === 'writings') {
      return { text: writingList(await read($, writing)) }
    }

    if (wanted.kind === 'writing') {
      const current = await read($, writing)
      const chosen = pickWriting(wanted.name, current)

      if (chosen === null) {
        return { text: `No typing bubble design "${wanted.name}".\n\n${writingList(current)}` }
      }

      await update($, writing, () => chosen)
      await $.store.set(WRITING_KEY, chosen)

      return { text: `Typing bubble: ${chosen}. ${writingBlurb(chosen)}.` }
    }

    if (wanted.kind === 'style') {
      const current = await read($, bubbleStyle)
      const chosen = pickStyle(wanted.name, current, Math.random())

      if (chosen === null) {
        return { text: `No bubble style "${wanted.name}".\n\n${styleList(current, await read($, theme))}` }
      }

      await update($, bubbleStyle, () => chosen)
      await $.store.set(STYLE_KEY, chosen)
      const look = await lookOf($, settings)

      return {
        text:
          chosen === AUTO_STYLE
            ? `Bubble style: auto, ${look.style} for ${look.theme}.`
            : `Bubble style: ${chosen}. ${styleBlurb(chosen)}.`,
      }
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
        name: look.labels.claude,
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

      const look = await lookOf($, settings)

      // The reply's text is held back (turn.step): a typing bubble stands in.
      if (e.props.mode === 'responding') {
        const stored = await read($, writing)
        const design = isWritingDesign(stored) ? stored : DEFAULT_WRITING

        if (design === 'plain') {
          return next({ ...e, props: { ...e.props, message: WRITING } })
        }

        const table = $.ui.resolve(e)
        const chatWidth = chatColumns(e.viewport?.columns, look.maxWidth)
        const columns = writingColumns(design, chatWidth)

        return bubble(table, {
          look,
          speaker: look.claude,
          label: look.labels.claude,
          width: bubbleWidth('x'.repeat(columns), look.labels.claude, chatWidth, ASSISTANT_SHARE),
          side: 'left',
          chatWidth,
          body: (
            <table.Client
              key={WRITING_CLIENT}
              module="./writing.tsx"
              props={{ design, color: look.claude.color, chars: await read($, written), columns }}
            />
          ),
        })
      }

      const isWorking = e.props.mode === 'tool-use' || e.props.mode === 'tool-input'
      const message = isWorking ? look.spinner.working : look.spinner.typing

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
