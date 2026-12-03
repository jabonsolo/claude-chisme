const SUMMARY_FIELDS = [
  'description',
  'command',
  'file_path',
  'notebook_path',
  'pattern',
  'url',
  'query',
  'skill',
] as const

const asRecord = (input: unknown): Record<string, unknown> =>
  typeof input === 'object' && input !== null
    ? (input as Record<string, unknown>)
    : {}

/** One-line hint of what a tool call did, from the first telling input field. */
export const toolSummary = (input: unknown, maxLength: number): string => {
  const record = asRecord(input)
  const field = SUMMARY_FIELDS.find(name => typeof record[name] === 'string')

  if (field === undefined) {
    return ''
  }

  const oneLine = String(record[field]).replace(/\s+/g, ' ').trim()

  return oneLine.length > maxLength
    ? `${oneLine.slice(0, Math.max(0, maxLength - 1))}…`
    : oneLine
}

/** `Read ×3 · Grep`: a folded run of calls, by tool, in first-call order. */
export const groupSummary = (tools: readonly string[]): string => {
  const counts = new Map<string, number>()

  for (const tool of tools) {
    counts.set(tool, (counts.get(tool) ?? 0) + 1)
  }

  return [...counts]
    .map(([tool, count]) => (count > 1 ? `${tool} ×${count}` : tool))
    .join(' · ')
}
