import type { PromptOrigin } from 'claude-code'

/**
 * How a user-role row is drawn, by where its message came from:
 * - `own`: your bubble, `via` saying how it reached the session when not typed here.
 * - `other`: a bubble on the left, under its sender's name.
 * - `notice`: a notification bar.
 * - `hidden`: nothing (Claude's own bookkeeping).
 * - `engine`: Claude Code's own row.
 */
export type OriginView =
  | { place: 'own'; via: string | null }
  | { place: 'other'; name: string; via: string | null }
  | { place: 'notice'; prefix: string | null }
  | { place: 'hidden' }
  | { place: 'engine' }

// The name a left bubble carries when the message names no sender.
const SENDER_OF: Partial<Record<PromptOrigin['kind'], string>> = {
  'peer-send-message': 'session',
  'projects-relay': 'relay',
  coordinator: 'coordinator',
  observer: 'observer',
  'observer-activity': 'activity',
}

/**
 * Where a user-role row goes, from its origin, its sender when the row names
 * one, and whether its text is a recorded subagent hand-back (a `peer` row
 * either way: the row itself can't tell a hand-back from a session's message).
 */
export const originView = (
  origin: PromptOrigin,
  from: { name: string } | undefined,
  isHandback = false,
): OriginView => {
  switch (origin.kind) {
    case 'composer':
    case 'sdk':
      return { place: 'own', via: null }
    case 'bridge':
      return { place: 'own', via: 'remote' }
    case 'slack-ping':
      return { place: 'own', via: 'Slack' }
    case 'auto-continuation':
      return { place: 'own', via: 'auto' }
    case 'plugin':
      return origin.asUser === true
        ? { place: 'own', via: origin.name }
        : { place: 'other', name: origin.name, via: 'plugin' }
    case 'task-notification':
      return { place: 'notice', prefix: null }
    case 'scheduled-trigger':
      return { place: 'notice', prefix: '↻ scheduled' }
    // Another Claude session's message, or a subagent's hand-back: that one is
    // Claude's own bookkeeping, not the conversation.
    case 'peer':
      if (isHandback) {
        return { place: 'hidden' }
      }

      return from === undefined
        ? { place: 'other', name: 'session', via: null }
        : { place: 'other', name: from.name, via: 'session' }
    case 'channel':
      return { place: 'other', name: from?.name ?? origin.server, via: from === undefined ? null : origin.server }
    case 'unclassified':
      return from === undefined ? { place: 'engine' } : { place: 'other', name: from.name, via: null }
    default: {
      const sender = SENDER_OF[origin.kind]

      if (from !== undefined) {
        return { place: 'other', name: from.name, via: sender ?? null }
      }

      return sender === undefined ? { place: 'engine' } : { place: 'other', name: sender, via: null }
    }
  }
}

/** A bubble's label with how its message arrived: `You · remote`. */
export const viaLabel = (label: string, via: string | null): string =>
  via === null ? label : `${label} · ${via}`

// Remote prompts remembered for matching their rows; older ones have long been drawn.
const MAX_REMOTE = 50

/** The remembered remote prompts with `text` added, newest last. */
export const addRemote = (held: readonly string[], text: string): string[] =>
  [...held, text.trim()].slice(-MAX_REMOTE)

/** Whether a row's text is a prompt that came over the Remote Control bridge. */
export const isRemoteText = (held: readonly string[], text: string): boolean => held.includes(text.trim())

const collapse = (text: string): string => text.replace(/\s+/g, ' ').trim()

// Your own prompts remembered, as keys, for matching their rows after a resume.
const MAX_OWN = 300

/** A short key for a prompt's text, whitespace collapsed: FNV-1a, 32 bits, in hex. */
export const promptKey = (text: string): string => {
  let hash = 0x811c9dc5

  for (const char of collapse(text)) {
    hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 0x01000193) >>> 0
  }

  return hash.toString(16).padStart(8, '0')
}

/** The remembered prompt keys with `text`'s added, newest last, each once. */
export const addOwnPrompt = (held: readonly string[], text: string): string[] => {
  const key = promptKey(text)

  return [...held.filter(each => each !== key), key].slice(-MAX_OWN)
}

/** Whether a row's text is a prompt you sent in this conversation. */
export const isOwnPrompt = (held: readonly string[], text: string): boolean => held.includes(promptKey(text))

// Hand-backs remembered for matching their rows; older ones have long been drawn.
const MAX_HANDBACKS = 50
const HANDBACK = '[Subagent hand-back]'
const REPORT_START = 'The report follows:'
const REPORT_END = '</agent-message>'

/**
 * The report a subagent's hand-back carries, whitespace collapsed, from the
 * text `prompt.submit` sees (the engine's framing around it); null for any
 * other message. The row shows the report alone, its lines unindented.
 */
export const handbackReport = (text: string): string | null => {
  if (!text.includes(HANDBACK)) {
    return null
  }

  const start = text.indexOf(REPORT_START)
  const body = start === -1 ? text : text.slice(start + REPORT_START.length)
  const end = body.indexOf(REPORT_END)

  return collapse(end === -1 ? body : body.slice(0, end))
}

/** The remembered hand-back reports with `report` added, newest last. */
export const addHandback = (held: readonly string[], report: string): string[] =>
  [...held, report].slice(-MAX_HANDBACKS)

/** Whether a `peer` row's text is a remembered hand-back report. */
export const isHandbackText = (held: readonly string[], text: string): boolean => held.includes(collapse(text))
