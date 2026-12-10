import type { PromptOrigin } from 'claude-code'
import { atom, read, update } from 'claude-code'

import { bubble } from './bubbles'
import { diagramColours } from './diagrams'
import { foldText, formatClock, formatDuration } from './format'
import { ASSISTANT_SHARE, AVATAR_COLUMNS, USER_SHARE, bubbleWidth, chatColumns } from './layout'
import { shownText } from './links'
import { FALLBACK_ROLE, isAgentHead, subagentHead } from './nicknames'
import {
  addHandback,
  addOwnPrompt,
  addRemote,
  handbackReport,
  isHandbackText,
  isOwnPrompt,
  isRemoteText,
  originView,
  viaLabel,
} from './origins'
import { BUBBLE_INSET, WINDOW_INSET, notification, segmentsBody, urlLabelMax } from './rows'
import { measureText, splitSegments } from './segments'
import { addStamp, isStamped, stampLabel } from './stamps'
import { lookOf } from './state'
import type { Context, On } from './state'
import { noticeParts } from './window'

// Shared state: the same plugin and key name the same value in every file.
// Prompts typed or sent as yours: the ones a resume replays unstamped.
const OWN_KINDS: ReadonlySet<PromptOrigin['kind']> = new Set(['composer', 'sdk', 'bridge'])

const isOff = atom({ plugin: 'chisme', key: 'isOff' } as const, false)
const stamps = atom({ plugin: 'chisme', key: 'stamps' } as const, {})
const remoteTexts = atom({ plugin: 'chisme', key: 'remote' } as const, [] as string[])
const agents = atom({ plugin: 'chisme', key: 'agents' } as const, {} as Record<string, string>)
const handbacks = atom({ plugin: 'chisme', key: 'handbacks' } as const, [] as string[])
const ownPrompts = atom({ plugin: 'chisme', key: 'ownPrompts' } as const, [] as string[])

// Rows drawn this soon after a (re)load are old turns: their end time is unknown.
const LOAD_SETTLE_MS = 5000

/** Messages: your prompts, Claude's replies, notices, command output and turn times. */
export function registerMessages(on: On, context: Context) {
  const { settings } = context
  // Module state: a reload starts these over, which only drops footer times.
  const doneAt = new Map<string, number>()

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

  // A prompt from the Remote Control bridge: its row says `composer` (the
  // engine stamps the stored message by its queue), so its text is kept here
  // as it arrives and the row matched to it.
  on('prompt.submit', async ($, e, next) => {
    if (e.origin.kind === 'bridge' && e.text.trim() !== '') {
      await update($, remoteTexts, held => addRemote(held, e.text), { lasts: 'transcript' })
    }

    // Your own prompt: a resume replays its row unstamped (`unclassified`, no
    // sender), like a teammate's block or an idle notice; its key tells it apart.
    if (OWN_KINDS.has(e.origin.kind) && e.text.trim() !== '') {
      await update($, ownPrompts, held => addOwnPrompt(held, e.text), { lasts: 'transcript' })
    }

    // A subagent's hand-back reaches its row as the report alone, under the
    // same `peer` origin as another session's message: its report is kept to
    // tell the two apart.
    const report = e.origin.kind === 'peer' ? handbackReport(e.text) : null

    if (report !== null) {
      await update($, handbacks, held => addHandback(held, report), { lasts: 'transcript' })
    }

    return next(e)
  })

  on(
    'ui.render',
    { component: 'UserMessage', surface: 'terminal' },
    async ($, e, next) => {
      const isStoredOwn =
        e.props.origin.kind === 'unclassified' &&
        e.props.from === undefined &&
        isOwnPrompt(await read($, ownPrompts), e.props.text)
      const isRemote =
        (e.props.origin.kind === 'composer' || isStoredOwn) && isRemoteText(await read($, remoteTexts), e.props.text)
      const isHandback =
        e.props.origin.kind === 'peer' && isHandbackText(await read($, handbacks), e.props.text)
      const origin = isRemote ? { kind: 'bridge' as const } : isStoredOwn ? { kind: 'composer' as const } : e.props.origin
      const view = originView(origin, e.props.from, isHandback)

      if (view.place === 'engine' || e.props.isExpanded || (await read($, isOff))) {
        return next(e)
      }

      if (view.place === 'hidden') {
        const { Box } = $.ui.resolve(e)

        return <Box />
      }

      const table = $.ui.resolve(e)
      const look = await lookOf($, settings)
      const chatWidth = chatColumns(e.viewport?.columns, look.maxWidth)

      if (view.place === 'notice') {
        const headline = e.props.text.trim().split('\n')[0] ?? ''

        if (headline === '') {
          return next(e)
        }

        if (view.prefix !== null) {
          const line = (
            <table.Text wrap="truncate-end">
              {view.prefix}
              <table.Text dimColor> · {headline}</table.Text>
            </table.Text>
          )

          return notification(table, line, look.noticeColor, look.noticeFill)
        }

        const parts = noticeParts(headline)
        const { tail, isFailure } = parts
        const { task } = e.props
        const seed = task?.toolUseId ?? task?.id
        const name = seed === undefined ? FALLBACK_ROLE : ((await read($, agents))[seed] ?? FALLBACK_ROLE)
        const head = look.agentNicknames ? (subagentHead(parts.head, name) ?? parts.head) : parts.head
        const icon = isAgentHead(parts.head) ? `${look.agent.avatar} ` : ''
        const line = (
          <table.Text wrap="truncate-end">
            {icon}
            {head}
            {isFailure ? (
              <table.Text color={look.warnColor}>{tail}</table.Text>
            ) : (
              <table.Text dimColor>{tail}</table.Text>
            )}
          </table.Text>
        )

        return notification(table, line, look.noticeColor, look.noticeFill)
      }

      const isOwn = view.place === 'own'
      const speaker = isOwn ? look.user : look.agent
      const label = isOwn ? viaLabel(look.labels.user, view.via) : viaLabel(view.name, view.via)
      const side = isOwn ? look.userSide : 'left'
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
        diagramColours(look),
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
      const isLive = context.loadedAt !== undefined && now - context.loadedAt > LOAD_SETTLE_MS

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
            diagramColours(look),
          )}
        </table.Box>
      )

      return notification(table, body, look.noticeColor, look.noticeFill)
    },
  ).catch((_, e, next) => next(e))
}
