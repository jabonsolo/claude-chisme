import { atom, read, update } from 'claude-code'

import { bubble } from './bubbles'
import { diffChip, diffStat } from './diffstat'
import { USER_SHARE, bubbleWidth, chatColumns } from './layout'
import { addAgent, roleOf } from './nicknames'
import { viaLabel } from './origins'
import {
  DEFAULT_COLUMNS,
  OUTCOME_MARK,
  WINDOW_INSET,
  activityLine,
  asRecord,
  foldButton,
  foldedRow,
  outcomeOf,
  outputWindow,
} from './rows'
import type { CallRef, Part } from './rows'
import { lookOf } from './state'
import type { Context, On } from './state'
import { groupSummary, toolSummary } from './summary'
import { callView } from './window'

// Shared state: the same plugin and key name the same value in every file.
const isOff = atom({ plugin: 'chisme', key: 'isOff' } as const, false)
const opened = atom({ plugin: 'chisme', key: 'opened' } as const, [] as string[])
const scrolled = atom({ plugin: 'chisme', key: 'scrolled' } as const, {} as Record<string, number>)
const agents = atom({ plugin: 'chisme', key: 'agents' } as const, {} as Record<string, string>)

// File-changing calls draw as a diff chip; ctrl+o shows the diff itself.
const FILE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])
const AGENT_TOOLS = new Set(['Agent', 'Task'])

/** Tool calls, their results and runs of them: hidden, folded or one line each. */
export function registerTools(on: On, { settings }: Context) {
  // A subagent's call is recorded as it starts, so each agent keeps one name.
  on('tool.call', async ($, e, next) => {
    const id = e.tool_use_id

    if (AGENT_TOOLS.has(e.tool) && id !== undefined) {
      const input = asRecord(e)
      const type = typeof input.subagent_type === 'string' ? input.subagent_type : undefined
      const name = typeof input.name === 'string' ? input.name : undefined

      try {
        await update($, agents, given => addAgent(given, id, type, name), { lasts: 'transcript' })
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        $.ui.toast(`chisme: could not record a subagent's nickname (${reason}).`)
      }
    }

    return next(e)
  })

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
            { text: `⚙ ${e.props.tool}${summary === '' ? '' : ` · ${summary}`} · ` },
            { text: outcome, color: look.warnColor },
          ],
          color: look.toolColor,
          fill: look.noticeFill,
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
          fill: look.noticeFill,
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
        const type = typeof input.subagent_type === 'string' ? input.subagent_type : undefined
        const kind = type ?? look.labels.agent
        const name = (await read($, agents))[e.props.tool_use_id] ?? roleOf(type)
        const label = look.agentNicknames ? viaLabel(name, kind) : kind
        const task = typeof input.description === 'string' ? input.description : ''
        const text = task === '' ? '✓ done' : `${task}  ✓ done`

        return bubble(table, {
          look,
          speaker: look.agent,
          label,
          width: bubbleWidth(text, label, chatWidth, USER_SHARE),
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
              ? [{ text: `⚙ ${tools} · ` }, { text: `${failed} not run or failed`, color: look.warnColor }]
              : [{ text: `⚙ ${tools}` }],
          color: look.toolColor,
          fill: look.noticeFill,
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
}
