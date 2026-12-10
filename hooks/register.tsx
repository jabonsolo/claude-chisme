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

// The choices made in an earlier session, from the store; one set here already wins.
async function restoreChoices($: EngineInterface): Promise<void> {
  const stored = await $.store.get(THEME_KEY)

  if (isTheme(stored) && (await read($, theme)) === DEFAULT_THEME) {
    await update($, theme, () => stored)
  }

  const storedStyle = await $.store.get(STYLE_KEY)

  if (isStyle(storedStyle) && (await read($, bubbleStyle)) === AUTO_STYLE) {
    await update($, bubbleStyle, () => storedStyle)
  }

  const storedBase = await $.store.get(BASE_KEY)

  if (isBaseChoice(storedBase) && (await read($, baseChoice)) === AUTO_BASE) {
    await update($, baseChoice, () => storedBase)
  }

  await detectBase($)

  const storedWriting = await $.store.get(WRITING_KEY)

  if (isWritingDesign(storedWriting) && (await read($, writing)) === DEFAULT_WRITING) {
    await update($, writing, () => storedWriting)
  }

  const storedSombrero = await $.store.get(SOMBRERO_KEY)

  if (isSombrero(storedSombrero) && (await read($, sombrero)) === DEFAULT_SOMBRERO) {
    await update($, sombrero, () => storedSombrero)
  }

  const storedBigote = await $.store.get(BIGOTE_KEY)

  if (isBigote(storedBigote) && (await read($, bigote)) === DEFAULT_BIGOTE) {
    await update($, bigote, () => storedBigote)
  }
}

export const register: Register = (on, options) => {
  const context: Context = { settings: readSettings(options), loadedAt: undefined }

  on('session.start', async ($, e, next) => {
    context.loadedAt = await $.clock.now()
    await $.command.register({
      name: 'chisme',
      description: "Chat bubble settings: /chisme opens a pane for the theme, bubble style, base, typing design and the logo's sombrero and bigote; /chisme help lists the subcommands",
      argumentHint: '[help|on|off|toggle|theme <name|next|random>|style <name|auto|next|random>|base <auto|dark|light>|writing <name|next>|sombrero <name|next>|bigote <name|next>]',
    })

    await restoreChoices($)

    return next(e)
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
