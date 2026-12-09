import { atom, read } from 'claude-code'
import type { Elements, Register } from 'claude-code'

import type { Settings } from './settings'
import { AUTO_STYLE, DEFAULT_THEME, resolveLook } from './themes'
import type { Look } from './themes'

/** The `on` a hooks module registers with, handed to each part of the mod. */
export type On = Parameters<Register>[0]
export type Table = Elements['terminal']
export type Dollar = Parameters<typeof read>[0]

/** What the mod's parts share for a load: /config's settings and when the load began. */
export type Context = { settings: Settings; loadedAt: number | undefined }

// The store keys the chosen theme, bubble style and typing design are kept under, across sessions.
export const THEME_KEY = 'theme'
export const STYLE_KEY = 'style'
export const WRITING_KEY = 'writing'

// The theme rows are drawn in; a write redraws every row that read it.
const theme = atom({ plugin: 'chat-bubbles', key: 'theme' } as const, DEFAULT_THEME)
// The bubble style, or auto for the theme's own.
const bubbleStyle = atom({ plugin: 'chat-bubbles', key: 'style' } as const, AUTO_STYLE)

/** The look to draw with now: /config's layout in the chosen theme. */
export async function lookOf($: Dollar, settings: Settings): Promise<Look> {
  return resolveLook(await read($, theme), settings, await read($, bubbleStyle))
}