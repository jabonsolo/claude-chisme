import { DIAGRAM_LANGUAGE, DIAGRAM_PADDING, diagramArt } from './diagrams'
import { readTable, tableMeasure } from './tables'
import type { TableData } from './tables'

export type Segment =
  | { kind: 'markdown'; text: string }
  | { kind: 'code'; language: string; source: string }
  | { kind: 'table'; table: TableData }

// A top-level fence: up to three spaces, then ``` or ~~~ and an optional language.
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)/
// Line-number gutter plus the code block's own padding, in columns.
const GUTTER_EXTRA = 5

const isFenceClose = (line: string, fence: string): boolean => {
  const trimmed = line.trim()
  const isSameChar = trimmed.startsWith(fence[0] ?? '`')

  return isSameChar && /^(`{3,}|~{3,})$/.test(trimmed) && trimmed.length >= fence.length
}

/** Splits a reply into markdown runs, top-level fenced code blocks and tables. */
export const splitSegments = (text: string): Segment[] => {
  const segments: Segment[] = []
  const lines = text.split('\n')
  let markdown: string[] = []
  let index = 0

  const flushMarkdown = () => {
    const joined = markdown.join('\n')

    if (joined.trim() !== '') {
      segments.push({ kind: 'markdown', text: joined })
    }

    markdown = []
  }

  while (index < lines.length) {
    const line = lines[index] ?? ''
    const open = FENCE_OPEN.exec(line)

    if (open === null) {
      // A table is laid out to the bubble's width: the markdown renderer would use the terminal's.
      const found = readTable(lines, index)

      if (found !== null) {
        flushMarkdown()
        segments.push({ kind: 'table', table: found.table })
        index = found.end
        continue
      }

      markdown.push(line)
      index += 1
      continue
    }

    const fence = open[1] ?? '```'
    const language = (open[2] ?? '').toLowerCase()
    const body: string[] = []
    index += 1

    while (index < lines.length && !isFenceClose(lines[index] ?? '', fence)) {
      body.push(lines[index] ?? '')
      index += 1
    }

    index += 1
    flushMarkdown()
    segments.push({ kind: 'code', language, source: body.join('\n') })
  }

  flushMarkdown()

  return segments
}

/** Text whose line lengths match what the bubble draws, for sizing it. */
export const measureText = (segments: Segment[]): string =>
  segments
    .map(segment => {
      if (segment.kind === 'markdown') {
        return segment.text
      }

      if (segment.kind === 'table') {
        return tableMeasure(segment.table)
      }

      const art = segment.language === DIAGRAM_LANGUAGE ? diagramArt(segment.source, Number.POSITIVE_INFINITY) : null

      // Blank lines as wide as the art in columns: its rows count code points,
      // not columns, and a URL in them must not be measured cut.
      if (art !== null) {
        return art.plain.map(() => ' '.repeat(art.width + DIAGRAM_PADDING)).join('\n')
      }

      const lines = segment.source.split('\n')
      const gutter = String(lines.length).length + GUTTER_EXTRA

      return lines.map(line => `${' '.repeat(gutter)}${line}`).join('\n')
    })
    .join('\n')
