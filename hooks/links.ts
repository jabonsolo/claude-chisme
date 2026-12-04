// A bare http(s) URL; trailing sentence punctuation is trimmed off after.
const BARE_URL = /https?:\/\/[^\s<>`"'()[\]]+(?:\([^\s<>`"'()]*\)[^\s<>`"'()[\]]*)*/g
const TRAILING = /[.,;:!?]+$/
// Inline code spans: their text stays as written.
const CODE_SPAN = /(`+)[\s\S]*?\1/g

const isInLink = (text: string, index: number): boolean => {
  const before = text.slice(Math.max(0, index - 2), index)

  return before.endsWith('](') || before.endsWith('<') || before.endsWith('[')
}

const ELLIPSIS = '…'
// Terminals that drop OSC 8 links: Claude Code then draws a link's text and
// its whole URL after it, so a cut label only adds to the line.
const LINKLESS_TERMINALS = new Set(['herdr'])

/**
 * Whether links drawn here open from their text: `FORCE_HYPERLINK` decides
 * when set (`0` is no), else every terminal but a known linkless one.
 */
export const drawsLinks = (
  termProgram: string | undefined,
  forceHyperlink: string | undefined,
): boolean => {
  if (forceHyperlink !== undefined && forceHyperlink !== '') {
    return forceHyperlink !== '0'
  }

  return !LINKLESS_TERMINALS.has(termProgram ?? '')
}

/** Longest a URL's text is drawn; a longer one is cut in the middle. */
export const MAX_URL_LABEL = 60

/**
 * A URL's text cut to `max` characters: the scheme dropped, then the middle
 * cut, keeping the host and the end (an MR number, an anchor). Short ones
 * are kept whole.
 */
export const shortUrl = (url: string, max: number): string => {
  if (url.length <= max) {
    return url
  }

  const bare = url.replace(/^https?:\/\//, '')

  if (bare.length <= max) {
    return bare
  }

  const slash = bare.indexOf('/')
  const host = slash === -1 ? bare : bare.slice(0, slash + 1)
  const tailRoom = max - host.length - 1

  if (tailRoom < 8) {
    return `${bare.slice(0, Math.max(1, max - 1))}${ELLIPSIS}`
  }

  return `${host}${ELLIPSIS}${bare.slice(bare.length - tailRoom)}`
}

const escapeLabel = (label: string): string => label.replace(/([[\]\\])/g, '\\$1')

const linkifyPlain = (text: string, maxLabel: number): string =>
  text.replace(BARE_URL, (match, offset: number) => {
    if (isInLink(text, offset)) {
      return match
    }

    const url = match.replace(TRAILING, '')
    const rest = match.slice(url.length)

    return `[${escapeLabel(shortUrl(url, maxLabel))}](${url})${rest}`
  })

/**
 * Markdown with each bare URL written as a link to itself, its text cut to
 * `maxLabel` so it fits on one line of the bubble: the link still opens the
 * whole URL, and nothing wraps it into pieces a terminal would read as two
 * links. Code spans and written links stay as they are.
 */
export const linkify = (markdown: string, maxLabel: number): string => {
  let result = ''
  let last = 0

  for (const span of markdown.matchAll(CODE_SPAN)) {
    const at = span.index ?? 0
    result += linkifyPlain(markdown.slice(last, at), maxLabel) + span[0]
    last = at + span[0].length
  }

  return result + linkifyPlain(markdown.slice(last), maxLabel)
}

/** The text as drawn, each bare URL by its cut text: for sizing the bubble. */
export const shownText = (text: string, maxLabel: number): string =>
  text.replace(BARE_URL, match => {
    const url = match.replace(TRAILING, '')

    return shortUrl(url, maxLabel) + match.slice(url.length)
  })
