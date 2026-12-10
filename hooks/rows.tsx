import { atom, update } from 'claude-code'
import type { RenderChildren } from 'claude-code'

import { DIAGRAM_LANGUAGE, DIAGRAM_PADDING, diagramArt } from './diagrams'
import type { DiagramColours } from './diagrams'
import { MAX_URL_LABEL, drawsLinks, linkify } from './links'
import { AVATAR_COLUMNS } from './layout'
import type { Segment } from './segments'
import type { Dollar, Table } from './state'
import type { Look } from './themes'
import { layoutTable } from './tables'
import { windowOf } from './window'
import type { CallView, Outcome } from './window'

// Shared state: the same plugin and key name the same value in every file.
const opened = atom({ plugin: 'chisme', key: 'opened' } as const, [] as string[])
const scrolled = atom({ plugin: 'chisme', key: 'scrolled' } as const, {} as Record<string, number>)

export const DEFAULT_COLUMNS = 80
// Columns a bubble's border and padding take from its text.
export const BUBBLE_INSET = 4
const MAX_OPENED = 200
// Lines an output window shows at once; ▲ ▼ page through the rest.
const WINDOW_LINES = 10
// Columns the fold's indent, bar and window border take beside the output.
export const WINDOW_INSET = 12

/** A run of text in a folded line, in its own colour or the line's dim. */
export type Part = { text: string; color?: string }


// Rows the bar's text holds; its Box clips it to the body's height.
const BAR_ROWS = 400

/**
 * A row that isn't anyone's message (a background task's notice, a slash
 * command's output), drawn like a notification: on the left, in line with the
 * bubbles, on a fill with a thin bar in the agents' colour down its left edge.
 * The bar is an absolute sibling after the body, so it paints over the fill.
 */
export const notification = (table: Table, body: RenderChildren, color: string, fill: string) => (
  <table.Box flexDirection="row" paddingLeft={AVATAR_COLUMNS + 1}>
    <table.Box flexDirection="column" backgroundColor={fill} paddingLeft={2} paddingRight={1} flexShrink={1}>
      {body}
    </table.Box>
    <table.Box
      position="absolute"
      left={AVATAR_COLUMNS + 1}
      top={0}
      bottom={0}
      width={1}
      overflow="hidden"
      backgroundColor={fill}
    >
      <table.Text color={color}>{'▏\n'.repeat(BAR_ROWS)}</table.Text>
    </table.Box>
  </table.Box>
)

/** Opens a folded row, or closes it again. */
const toggleOpen = (list: string[], rowId: string): string[] =>
  list.includes(rowId)
    ? list.filter(id => id !== rowId)
    : [...list, rowId].slice(-MAX_OPENED)


/** A line that opens and closes what's under it: `› text`, then `⌄ text`. */
export function foldButton($: Dollar, table: Table, rowId: string, parts: Part[], isOpen: boolean) {
  return (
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
}

/**
 * A notification folded into one line. A click opens it, with `content`
 * under the line inside the notification, and closes it again.
 */
export function foldedRow(
  $: Dollar,
  table: Table,
  args: { rowId: string; parts: Part[]; color: string; fill: string; isOpen: boolean; content: RenderChildren },
) {
  const { rowId, parts, color, fill, isOpen, content } = args
  const body = (
    <table.Box flexDirection="column">
      {foldButton($, table, rowId, parts, isOpen)}
      {isOpen ? content : null}
    </table.Box>
  )

  return notification(table, body, color, fill)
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
export function outputWindow(
  $: Dollar,
  table: Table,
  args: { look: Look; windowKey: string; view: CallView; offset: number; width: number },
) {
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

export type CallRef = {
  key: string
  tool: string
  input: unknown
  output: unknown
  outcome: Outcome
}

export const OUTCOME_MARK = { ok: '✓', failed: '✗', interrupted: '⊘' } as const

export const outcomeOf = (call: { isErrored: boolean; isInterrupted: boolean }): Outcome =>
  call.isInterrupted ? 'interrupted' : call.isErrored ? 'failed' : 'ok'

/** A compact activity row under Claude's bubbles: `⚙ Bash · npm test`. */
export const activityLine = ({ Text }: Table, text: string) => (
  <Text dimColor wrap="truncate-end">
    {`  ${text}`}
  </Text>
)

/**
 * The longest a bare URL's text is drawn, or null to draw URLs whole: where
 * the terminal drops links, the whole URL is drawn after a cut label anyway.
 */
export const urlLabelMax = (
  termProgram: string | undefined,
  forceHyperlink: string | undefined,
): number | null => (drawsLinks(termProgram, forceHyperlink) ? MAX_URL_LABEL : null)

/**
 * Markdown runs and fenced code, code highlighted and numbered on its own
 * background, a Mermaid block drawn as its diagram where it fits (in
 * `diagram`'s colours); bare URLs cut to `maxLabel`, or left whole when it is null.
 */
export const segmentsBody = (
  { Box, Code, Markdown, Text }: Table,
  segments: Segment[],
  codeBackground: string,
  textWidth: number,
  maxLabel: number | null,
  diagram: DiagramColours,
) =>
  segments.map((segment, index) => {
    if (segment.kind === 'markdown') {
      const text =
        maxLabel === null ? segment.text : linkify(segment.text, Math.min(textWidth, maxLabel))

      return <Markdown text={text} />
    }

    const isFollowedByText = segments[index + 1]?.kind === 'markdown'

    if (segment.kind === 'table') {
      return (
        <Box flexDirection="column" marginTop={index === 0 ? 0 : 1} marginBottom={isFollowedByText ? 1 : 0}>
          {layoutTable(segment.table, textWidth).map(line => (
            <Text weight={line.isHeader ? 'bold' : undefined} wrap="truncate-end">
              {line.text === '' ? ' ' : line.text}
            </Text>
          ))}
        </Box>
      )
    }

    const art =
      segment.language === DIAGRAM_LANGUAGE ? diagramArt(segment.source, textWidth - DIAGRAM_PADDING) : null

    if (art !== null) {
      return (
        <Box
          flexDirection="column"
          backgroundColor={codeBackground}
          paddingX={1}
          marginTop={index === 0 ? 0 : 1}
          marginBottom={isFollowedByText ? 1 : 0}
        >
          {art.styled.map(spans => (
            <Text wrap="truncate-end">
              {spans.length === 0
                ? ' '
                : spans.map(span => (
                    <Text color={diagram[span.role]} weight={span.role === 'title' ? 'bold' : undefined}>
                      {span.text}
                    </Text>
                  ))}
            </Text>
          ))}
        </Box>
      )
    }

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

export const asRecord = (input: unknown): Record<string, unknown> =>
  typeof input === 'object' && input !== null
    ? (input as Record<string, unknown>)
    : {}
