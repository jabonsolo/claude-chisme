import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import { registerChatCommand } from './chat-command'
import { registerMessages } from './messages'
import { readSettings } from './settings'
import { STYLE_KEY, THEME_KEY, WRITING_KEY } from './state'
import type { Context } from './state'
import { AUTO_STYLE, DEFAULT_THEME, isStyle, isTheme } from './themes'
import { registerSystem } from './system'
import { registerTools } from './tools'
import { registerTyping } from './typing'
import { DEFAULT_WRITING, isWritingDesign } from './writing-frames'

// Shared state: the same plugin and key name the same value in every file.
const bubbleStyle = atom({ plugin: 'chat-bubbles', key: 'style' } as const, AUTO_STYLE)
const theme = atom({ plugin: 'chat-bubbles', key: 'theme' } as const, DEFAULT_THEME)
const writing = atom({ plugin: 'chat-bubbles', key: 'writing' } as const, DEFAULT_WRITING as string)

export { parseChat, pickStyle, pickTheme, pickWriting, styleList, themeList, writingList } from './chat-command'
export type { ChatCommand } from './chat-command'
export { WRITING } from './typing'

export const register: Register = (on, options) => {
  const context: Context = { settings: readSettings(options), loadedAt: undefined }

  on('session.start', async ($, e, next) => {
    context.loadedAt = await $.clock.now()
    await $.command.register({
      name: 'chat',
      description: 'Chat bubble view on or off, its theme, bubble style or typing design: /chat [on|off|theme|style|writing]',
      argumentHint: '[on|off|theme <name|next|random>|style <name|auto|next|random>|writing <name|next>]',
    })

    // The theme chosen in an earlier session; one set here already wins.
    const stored = await $.store.get(THEME_KEY)

    if (isTheme(stored) && (await read($, theme)) === DEFAULT_THEME) {
      await update($, theme, () => stored)
    }

    const storedStyle = await $.store.get(STYLE_KEY)

    if (isStyle(storedStyle) && (await read($, bubbleStyle)) === AUTO_STYLE) {
      await update($, bubbleStyle, () => storedStyle)
    }

    const storedWriting = await $.store.get(WRITING_KEY)

    if (isWritingDesign(storedWriting) && (await read($, writing)) === DEFAULT_WRITING) {
      await update($, writing, () => storedWriting)
    }

    return next(e)
  })


  registerMessages(on, context)
  registerTools(on, context)
  registerTyping(on, context)
  registerSystem(on, context)
  registerChatCommand(on, context)
}
