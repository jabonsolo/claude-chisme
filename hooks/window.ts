const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}

// Longest output kept for the window; the rest is cut with a note.
const MAX_CHARS = 20_000

const outputOf = (output: unknown): string => {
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

/**
 * What a call's window shows: the command (or other telling input) after `$`,
 * then what it printed. A call with nothing printed says why.
 */
export const callText = (
  input: unknown,
  output: unknown,
  outcome: 'ok' | 'failed' | 'interrupted',
): string => {
  const record = asRecord(input)
  const command = ['command', 'file_path', 'pattern', 'url', 'query']
    .map(name => record[name])
    .find((value): value is string => typeof value === 'string')
  const printed = outputOf(output).replace(/\s+$/, '')
  const empty = outcome === 'ok' ? '(no output)' : `(${outcome}, no output)`
  const body = printed === '' ? empty : printed
  const cut =
    body.length > MAX_CHARS ? `${body.slice(0, MAX_CHARS)}\n… (cut; ctrl+o shows all)` : body

  return command === undefined ? cut : `$ ${command}\n${cut}`
}

export type Window = { lines: string[]; offset: number; total: number }

/** The `height` lines from `offset`, clamped so the window never runs past the end. */
export const windowOf = (text: string, offset: number, height: number): Window => {
  const all = text.split('\n')
  const last = Math.max(0, all.length - height)
  const from = Math.min(Math.max(0, Math.floor(offset)), last)

  return { lines: all.slice(from, from + height), offset: from, total: all.length }
}
