// A bare http(s) URL; trailing sentence punctuation is trimmed off after.
const BARE_URL = /https?:\/\/[^\s<>`"'()[\]]+(?:\([^\s<>`"'()]*\)[^\s<>`"'()[\]]*)*/g
const TRAILING = /[.,;:!?]+$/
// Inline code spans: their text stays as written.
const CODE_SPAN = /(`+)[\s\S]*?\1/g

const isInLink = (text: string, index: number): boolean => {
  const before = text.slice(Math.max(0, index - 2), index)

  return before.endsWith('](') || before.endsWith('<') || before.endsWith('[')
}

const linkifyPlain = (text: string): string =>
  text.replace(BARE_URL, (match, offset: number) => {
    if (isInLink(text, offset)) {
      return match
    }

    const url = match.replace(TRAILING, '')
    const rest = match.slice(url.length)

    return `[${url}](${url})${rest}`
  })

/**
 * Markdown with each bare URL written as a link to itself, so it draws as one
 * hyperlink: a URL the bubble wraps stays one link to click, where a terminal
 * reading the plain text would find two. Code spans and links stay as written.
 */
export const linkify = (markdown: string): string => {
  let result = ''
  let last = 0

  for (const span of markdown.matchAll(CODE_SPAN)) {
    const at = span.index ?? 0
    result += linkifyPlain(markdown.slice(last, at)) + span[0]
    last = at + span[0].length
  }

  return result + linkifyPlain(markdown.slice(last))
}

/** Length of the longest URL in the text, 0 when it has none. */
export const longestUrl = (text: string): number =>
  Math.max(0, ...Array.from(text.matchAll(BARE_URL), match => match[0].replace(TRAILING, '').length))
