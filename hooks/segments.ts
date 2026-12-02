export type Segment =
  | { kind: 'markdown'; text: string }
  | { kind: 'code'; language: string; source: string }

// A top-level fence: up to three spaces, then ``` or ~~~ and an optional language.
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)/
// Line-number gutter plus the code block's own padding, in columns.
const GUTTER_EXTRA = 5

const isFenceClose = (line: string, fence: string): boolean => {
  const trimmed = line.trim()
  const isSameChar = trimmed.startsWith(fence[0] ?? '`')

  return isSameChar && /^(`{3,}|~{3,})$/.test(trimmed) && trimmed.length >= fence.length
}

/** Splits a reply into markdown runs and top-level fenced code blocks. */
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

      const lines = segment.source.split('\n')
      const gutter = String(lines.length).length + GUTTER_EXTRA

      return lines.map(line => `${' '.repeat(gutter)}${line}`).join('\n')
    })
    .join('\n')
