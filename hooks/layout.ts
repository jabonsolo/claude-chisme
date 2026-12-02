const BORDER_AND_PADDING = 4
const MIN_BUBBLE = 12
const DEFAULT_COLUMNS = 80

export const USER_SHARE = 0.7
export const ASSISTANT_SHARE = 0.9

/** Width of a bubble: hugs short text, caps long text at a share of the screen. */
export const bubbleWidth = (
  text: string,
  label: string,
  columns: number | undefined,
  share: number,
): number => {
  const available = columns ?? DEFAULT_COLUMNS
  const cap = Math.max(MIN_BUBBLE, Math.floor(available * share))
  const longestLine = Math.max(
    label.length,
    ...text.split('\n').map(line => line.length),
  )

  return Math.min(cap, Math.max(MIN_BUBBLE, longestLine + BORDER_AND_PADDING))
}
