const MS_PER_SECOND = 1000
const SECONDS_PER_MINUTE = 60
const MINUTES_PER_HOUR = 60

export type Folded = { text: string; hiddenLines: number }

/** Keeps the first `maxLines` lines of a long message; 0 keeps all of it. */
export const foldText = (text: string, maxLines: number): Folded => {
  const lines = text.split('\n')

  if (maxLines <= 0 || lines.length <= maxLines) {
    return { text, hiddenLines: 0 }
  }

  return {
    text: lines.slice(0, maxLines).join('\n'),
    hiddenLines: lines.length - maxLines,
  }
}

/** "10:11 AM", matching the clock Claude Code shows on its turn line. */
export const formatClock = (epochMs: number): string => {
  const date = new Date(epochMs)
  const hours = date.getHours()
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const suffix = hours < 12 ? 'AM' : 'PM'
  const hour12 = hours % 12 === 0 ? 12 : hours % 12

  return `${hour12}:${minutes} ${suffix}`
}

/** "2s", "1m 4s", "1h 2m", as Claude Code formats a turn's length. */
export const formatDuration = (durationMs: number): string => {
  const totalSeconds = Math.max(0, Math.round(durationMs / MS_PER_SECOND))
  const seconds = totalSeconds % SECONDS_PER_MINUTE
  const totalMinutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE)
  const minutes = totalMinutes % MINUTES_PER_HOUR
  const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR)

  if (hours > 0) {
    return `${hours}h ${minutes}m`
  }

  return totalMinutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`
}
