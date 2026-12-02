const BORDER_AND_PADDING = 4
const MIN_BUBBLE = 12
// Room the avatar and its space take next to the label in the top border.
const LABEL_EXTRA = 2
const ELLIPSIS = '…'
const DEFAULT_COLUMNS = 80

/** Columns the avatar beside a bubble takes: the glyph and a space. */
export const AVATAR_COLUMNS = 2
export const USER_SHARE = 0.7
export const ASSISTANT_SHARE = 0.9

/** Columns the chat draws in: the terminal's, capped by the maxWidth setting. */
export const chatColumns = (columns: number | undefined, maxWidth: number): number => {
  const available = columns ?? DEFAULT_COLUMNS

  return maxWidth > 0 ? Math.min(available, maxWidth) : available
}

/** Width of a bubble: hugs short text, caps long text at a share of the chat. */
export const bubbleWidth = (
  text: string,
  label: string,
  columns: number | undefined,
  share: number,
): number => {
  const available = (columns ?? DEFAULT_COLUMNS) - AVATAR_COLUMNS
  const cap = Math.max(MIN_BUBBLE, Math.floor(available * share))
  const longestLine = Math.max(
    label.length + LABEL_EXTRA,
    ...text.split('\n').map(line => line.length),
  )

  return Math.min(cap, Math.max(MIN_BUBBLE, longestLine + BORDER_AND_PADDING))
}

/**
 * The label drawn in a bubble's top border, right after the corner: avatar,
 * name and a closing space. It leaves the corners and at least one border
 * dash free, truncating the name with an ellipsis; '' when nothing fits.
 */
export const borderLabel = (avatar: string, label: string, width: number): string => {
  const room = width - 4
  const chars = Array.from(`${avatar} ${label}`)

  if (room < 2) {
    return ''
  }

  if (chars.length <= room) {
    return `${chars.join('')} `
  }

  return `${chars.slice(0, room - 1).join('')}${ELLIPSIS} `
}
