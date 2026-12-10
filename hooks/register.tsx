import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { detectBase, registerBase } from './base'
import { DEFAULT_BIGOTE, DEFAULT_SOMBRERO, isBigote, isSombrero } from './charro'
import type { Bigote, Sombrero } from './charro'
import { registerChatCommand } from './chat-command'
import { registerMessages } from './messages'
import { registerPane } from './pane'
import { readSettings } from './settings'
import { BASE_KEY, BIGOTE_KEY, SOMBRERO_KEY, STYLE_KEY, THEME_KEY, WRITING_KEY } from './state'
import type { Context } from './state'
import { AUTO_BASE, AUTO_STYLE, DEFAULT_THEME, isBaseChoice, isStyle, isTheme } from './themes'
import { registerSystem } from './system'
import { registerTools } from './tools'
import { registerTyping } from './typing'
import { DEFAULT_WRITING, isWritingDesign } from './writing-frames'

// Shared state: the same plugin and key name the same value in every file.
const baseChoice = atom({ plugin: 'chisme', key: 'base' } as const, AUTO_BASE)
const bubbleStyle = atom({ plugin: 'chisme', key: 'style' } as const, AUTO_STYLE)
const theme = atom({ plugin: 'chisme', key: 'theme' } as const, DEFAULT_THEME)
const writing = atom({ plugin: 'chisme', key: 'writing' } as const, DEFAULT_WRITING as string)
const sombrero = atom({ plugin: 'chisme', key: 'sombrero' } as const, DEFAULT_SOMBRERO as Sombrero)
const bigote = atom({ plugin: 'chisme', key: 'bigote' } as const, DEFAULT_BIGOTE as Bigote)

export { baseList, outfitList, parseChat, pickBase, pickOutfit, pickStyle, pickTheme, pickWriting, styleList, themeList, writingList } from './chat-command'
export type { ChatCommand } from './chat-command'
export { WRITING } from './typing'

/**
 * The choices made in an earlier session, from the store; one set here already
 * wins. Every read goes out at once and every write lands together, so the
 * rows drawn before it redraw once, not once per choice.
 */
async function restoreChoices($: EngineInterface): Promise<void> {
  const [
    ,
    storedTheme,
    storedStyle,
    storedBase,
    storedWriting,
    storedSombrero,
    storedBigote,
    currentTheme,
    currentStyle,
    currentBase,
    currentWriting,
    currentSombrero,
    currentBigote,
  ] = await Promise.all([
    detectBase($),
    $.store.get(THEME_KEY),
    $.store.get(STYLE_KEY),
    $.store.get(BASE_KEY),
    $.store.get(WRITING_KEY),
    $.store.get(SOMBRERO_KEY),
    $.store.get(BIGOTE_KEY),
    read($, theme),
    read($, bubbleStyle),
    read($, baseChoice),
    read($, writing),
    read($, sombrero),
    read($, bigote),
  ])
  const writes: Promise<unknown>[] = []

  if (isTheme(storedTheme) && currentTheme === DEFAULT_THEME) {
    writes.push(update($, theme, () => storedTheme))
  }

  if (isStyle(storedStyle) && currentStyle === AUTO_STYLE) {
    writes.push(update($, bubbleStyle, () => storedStyle))
  }

  if (isBaseChoice(storedBase) && currentBase === AUTO_BASE) {
    writes.push(update($, baseChoice, () => storedBase))
  }

  if (isWritingDesign(storedWriting) && currentWriting === DEFAULT_WRITING) {
    writes.push(update($, writing, () => storedWriting))
  }

  if (isSombrero(storedSombrero) && currentSombrero === DEFAULT_SOMBRERO) {
    writes.push(update($, sombrero, () => storedSombrero))
  }

  if (isBigote(storedBigote) && currentBigote === DEFAULT_BIGOTE) {
    writes.push(update($, bigote, () => storedBigote))
  }

  await Promise.all(writes)
}

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

export const register: Register = (on, options) => {
  const context: Context = { settings: readSettings(options), loadedAt: undefined }

  on('session.start', async ($, e, next) => {
    context.loadedAt = await $.clock.now()
    // Registering and restoring run beside core's own start: the rows draw
    // before session.start anyway, so nothing waits on them.
    const starting = Promise.allSettled([
      $.command.register({
        name: 'chisme',
        description: "Chat bubble settings: /chisme opens a pane for the theme, bubble style, base, typing design and the logo's sombrero and bigote; /chisme help lists the subcommands",
        argumentHint: '[help|on|off|toggle|theme <name|next|random>|style <name|auto|next|random>|base <auto|dark|light>|writing <name|next>|sombrero <name|next>|bigote <name|next>]',
      }),
      restoreChoices($),
    ])
    const result = await next(e)

    for (const outcome of await starting) {
      if (outcome.status === 'rejected') {
        $.ui.toast(`chisme: could not finish starting (${reasonOf(outcome.reason)}); /chisme may be missing or your choices not restored.`)
      }
    }

    return result
  })

  // A /clear or a resume binds a session whose state starts empty, and no
  // session.start fires for it: bring the stored choices back.
  on('session.load', async ($, e, next) => {
    const result = await next(e)

    if (result.id !== undefined) {
      await restoreChoices($)
    }

    return result
  }).catch(($, e, next) => {
    // The swap stands either way: next(e) replays what it settled to.
    $.ui.toast(`chisme: could not restore your choices after the session changed (${next.error.message ?? next.error.kind}).`)

    return next(e)
  })


  registerMessages(on, context)
  registerTools(on, context)
  registerTyping(on, context)
  registerSystem(on, context)
  registerBase(on)
  registerChatCommand(on, context)
  registerPane(on, context)
}
