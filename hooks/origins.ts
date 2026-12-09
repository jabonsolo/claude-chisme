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

/** Where a user-role row goes, from its origin and its sender, when the row names one. */
export const originView = (origin: PromptOrigin, from: { name: string } | undefined): OriginView => {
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
    // A subagent's hand-back is Claude's own bookkeeping, not the conversation.
    case 'peer':
      return { place: 'hidden' }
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
