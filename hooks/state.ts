import { atom, read } from 'claude-code'
import type { Elements, Register } from 'claude-code'

import type { Settings } from './settings'
import { AUTO_BASE, AUTO_STYLE, DEFAULT_THEME, resolveBase, resolveLook } from './themes'
import type { Base } from './themes'
import type { Look } from './themes'

/** The `on` a hooks module registers with, handed to each part of the mod. */
export type On = Parameters<Register>[0]
export type Table = Elements['terminal']
export type Dollar = Parameters<typeof read>[0]

/** What the mod's parts share for a load: /config's settings and when the load began. */
export type Context = { settings: Settings; loadedAt: number | undefined }

// The store keys the chosen theme, bubble style, typing design and logo outfit are kept under, across sessions.
export const THEME_KEY = 'theme'
export const STYLE_KEY = 'style'
export const WRITING_KEY = 'writing'
export const BASE_KEY = 'base'
export const SOMBRERO_KEY = 'sombrero'
export const BIGOTE_KEY = 'bigote'

// The theme rows are drawn in; a write redraws every row that read it.
const theme = atom({ plugin: 'chisme', key: 'theme' } as const, DEFAULT_THEME)
// The bubble style, or auto for the theme's own.
const bubbleStyle = atom({ plugin: 'chisme', key: 'style' } as const, AUTO_STYLE)

// The base chosen with /chisme base: auto, dark or light.
const baseChoice = atom({ plugin: 'chisme', key: 'base' } as const, AUTO_BASE)
// The base Claude Code's own theme gives (see detectBase); dark until it is read.
const detectedBase = atom({ plugin: 'chisme', key: 'detectedBase' } as const, 'dark' as Base)

/** The look to draw with now: /config's layout in the chosen theme. */
export async function lookOf($: Dollar, settings: Settings): Promise<Look> {
  const base = resolveBase(await read($, baseChoice), await read($, detectedBase))

  return resolveLook(await read($, theme), settings, await read($, bubbleStyle), base)
}