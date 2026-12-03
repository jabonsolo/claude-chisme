import { formatClock, formatDuration } from './format'

/** A reply's last text row id → [when its turn ended, the turn's length], in ms. */
export type Stamps = Record<string, [number, number]>

// Turns kept: the state that lasts with a transcript is capped in size.
const MAX_STAMPS = 300
// How far apart the footer's duration and the turn's own may be and still match.
const DURATION_SLACK_MS = 2000

/** The stamps with one more turn, dropping the oldest past the cap. */
export const addStamp = (
  stamps: Stamps,
  rowId: string,
  endedAt: number,
  durationMs: number,
  cap = MAX_STAMPS,
): Stamps => {
  const entries = Object.entries({ ...stamps, [rowId]: [endedAt, durationMs] })

  return Object.fromEntries(entries.slice(-cap)) as Stamps
}

/** `1:50 PM · 11s`, as a bubble's bottom border carries it. */
export const stampLabel = ([endedAt, durationMs]: [number, number]): string =>
  `${formatClock(endedAt)} · ${formatDuration(durationMs)}`

/**
 * Whether a turn of this length has its time drawn in a bubble already, so
 * its footer row can go. The footer names no row, so its length is the link.
 */
export const isStamped = (stamps: Stamps, durationMs: number): boolean =>
  Object.values(stamps).some(
    ([, ms]) => Math.abs(ms - durationMs) <= DURATION_SLACK_MS,
  )

/** Whether an assistant row's blocks hold text, the part a bubble draws. */
export const hasText = (content: unknown): boolean =>
  Array.isArray(content) &&
  content.some(block => {
    const record =
      typeof block === 'object' && block !== null ? (block as Record<string, unknown>) : {}

    return record.type === 'text' && typeof record.text === 'string' && record.text.trim() !== ''
  })
