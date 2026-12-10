const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}

// Longest output kept for the window; the rest is cut with a note.
const MAX_CHARS = 20_000
// Lines of a long command shown above its output.
const MAX_COMMAND_LINES = 3
const CUT_NOTE = '… (cut; ctrl+o shows all)'

export type Outcome = 'ok' | 'failed' | 'interrupted'

/**
 * What a call's window draws: the command it ran (highlighted as shell), then
 * a body to page through. `source` bodies are highlighted by `path`, starting
 * at line `startLine`; `diff` bodies colour their `+` and `-` lines.
 */
export type CallView = {
  command: string | null
  kind: 'plain' | 'source' | 'diff'
  path: string | null
  startLine: number
  lines: string[]
}

const capped = (text: string): string =>
  text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS)}\n${CUT_NOTE}` : text

const printedOf = (output: unknown): string => {
  if (output === undefined || output === null) {
    return ''
  }

  if (typeof output === 'string') {
    return output
  }

  const record = asRecord(output)
  const streams = ['stdout', 'stderr'].map(name => record[name]).filter(
    (stream): stream is string => typeof stream === 'string' && stream.trim() !== '',
  )

  if (streams.length > 0) {
    return streams.map(stream => stream.replace(/\s+$/, '')).join('\n')
  }

  return JSON.stringify(output, null, 2) ?? ''
}

const commandOf = (input: unknown): string | null => {
  const record = asRecord(input)
  const value = ['command', 'pattern', 'url', 'query']
    .map(name => record[name])
    .find((field): field is string => typeof field === 'string')

  if (value === undefined) {
    return null
  }

  const lines = value.split('\n')

  return lines.length > MAX_COMMAND_LINES
    ? `${lines.slice(0, MAX_COMMAND_LINES).join('\n')}\n…`
    : value
}

const pathOf = (input: unknown, output: unknown): string | null => {
  const fromOutput = asRecord(output).filePath ?? asRecord(asRecord(output).file).filePath
  const fromInput = asRecord(input).file_path ?? asRecord(input).notebook_path
  const path = fromOutput ?? fromInput

  return typeof path === 'string' ? path : null
}

const patchLines = (patch: unknown): string[] | null => {
  if (!Array.isArray(patch) || patch.length === 0) {
    return null
  }

  return patch.flatMap(hunk => {
    const record = asRecord(hunk)
    const header = `@@ -${record.oldStart},${record.oldLines} +${record.newStart},${record.newLines} @@`
    const lines = Array.isArray(record.lines)
      ? record.lines.filter((line): line is string => typeof line === 'string')
      : []

    return [header, ...lines]
  })
}

/** The window's view of one call, from its input, its result and how it ended. */
export const callView = (
  tool: string,
  input: unknown,
  output: unknown,
  outcome: Outcome,
): CallView => {
  const record = asRecord(output)
  const path = pathOf(input, output)
  const empty = outcome === 'ok' ? '(no output)' : `(${outcome}, no output)`
  const plain = (text: string): CallView => ({
    command: commandOf(input),
    kind: 'plain',
    path,
    startLine: 1,
    lines: capped(text === '' ? empty : text).split('\n'),
  })

  if (outcome !== 'ok') {
    return plain(printedOf(output).replace(/\s+$/, ''))
  }

  const diff = patchLines(record.structuredPatch)

  if (diff !== null) {
    return { command: null, kind: 'diff', path, startLine: 1, lines: diff }
  }

  const file = asRecord(record.file)
  const content =
    tool === 'Write' ? record.content : tool === 'Read' ? file.content : undefined

  if (typeof content === 'string' && path !== null) {
    const startLine = typeof file.startLine === 'number' ? file.startLine : 1

    return {
      command: null,
      kind: 'source',
      path,
      startLine,
      lines: capped(content.replace(/\s+$/, '')).split('\n'),
    }
  }

  return plain(printedOf(output).replace(/\s+$/, ''))
}

export type Window = { lines: string[]; offset: number; total: number }

/** The `height` lines from `offset`, clamped so the window never runs past the end. */
export const windowOf = (lines: string[], offset: number, height: number): Window => {
  const last = Math.max(0, lines.length - height)
  const from = Math.min(Math.max(0, Math.floor(offset)), last)

  return { lines: lines.slice(from, from + height), offset: from, total: lines.length }
}

/**
 * A background task's notice split for drawing: what ran (`Background command
 * "npm test"`), then how it ended (` completed (exit code 0)`), and whether
 * that ending is a failure (a non-zero exit, a failed or killed task).
 */
export const noticeParts = (
  text: string,
): { head: string; tail: string; isFailure: boolean } => {
  // The first quoted name ends the head, so a status word inside it (`"Fix finished tests"`) stays there.
  const ending = ' (?:completed|failed|finished|was stopped|stopped|was killed|killed|timed out)\\b.*'
  const match = new RegExp(`^([^"]*"[^"]*")(${ending})$`).exec(text) ?? new RegExp(`^(.*?)(${ending})$`).exec(text)

  if (match === null) {
    return { head: text, tail: '', isFailure: false }
  }

  const tail = match[2] ?? ''
  const exit = /exit code (\d+)/.exec(tail)
  const isFailure = exit !== null ? exit[1] !== '0' : !/ (completed|finished)\b/.test(tail)

  return { head: match[1] ?? '', tail, isFailure }
}
