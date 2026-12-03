const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

/**
 * A darker shade of a hex colour (`factor` 0.5 halves each channel), for the
 * bubble's depth edge. Null for a theme colour name: its value isn't known here.
 */
export const shade = (color: string, factor: number): string | null => {
  const match = HEX.exec(color.trim())

  if (match === null) {
    return null
  }

  const digits = match[1] ?? ''
  const full = digits.length === 3 ? [...digits].map(d => d + d).join('') : digits
  const channels = [0, 2, 4].map(at => parseInt(full.slice(at, at + 2), 16))
  const darker = channels.map(value =>
    Math.round(value * factor)
      .toString(16)
      .padStart(2, '0'),
  )

  return `#${darker.join('')}`
}
