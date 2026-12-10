import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import { BIGOTES, DEFAULT_BIGOTE, DEFAULT_SOMBRERO, OUTFIT_BLURBS, SOMBREROS } from './charro'
import type { Bigote, Sombrero } from './charro'
import { BASE_KEY, BIGOTE_KEY, lookOf, SOMBRERO_KEY, STYLE_KEY, THEME_KEY, WRITING_KEY } from './state'
import type { Context, On } from './state'
import type { Settings } from './settings'
import {
  AUTO_BASE,
  AUTO_STYLE,
  BASE_NAMES,
  DEFAULT_THEME,
  STYLE_NAMES,
  THEME_NAMES,
  isBaseChoice,
  isStyle,
  isTheme,
  nextOf,
  nextTheme,
  randomOf,
  randomTheme,
  resolveBase,
  styleBlurb,
  themeBlurb,
  themeStyle,
} from './themes'
import { DEFAULT_WRITING, WRITING_DESIGNS, isWritingDesign, nextWriting, writingBlurb } from './writing-frames'
import type { WritingDesign } from './writing-frames'
import type { Base } from './themes'

// Shared state: the same plugin and key name the same value in every file.
const baseChoice = atom({ plugin: 'chisme', key: 'base' } as const, AUTO_BASE)
const detectedBase = atom({ plugin: 'chisme', key: 'detectedBase' } as const, 'dark' as Base)
const bubbleStyle = atom({ plugin: 'chisme', key: 'style' } as const, AUTO_STYLE)
const isOff = atom({ plugin: 'chisme', key: 'isOff' } as const, false)
const theme = atom({ plugin: 'chisme', key: 'theme' } as const, DEFAULT_THEME)
const writing = atom({ plugin: 'chisme', key: 'writing' } as const, DEFAULT_WRITING as string)
const sombrero = atom({ plugin: 'chisme', key: 'sombrero' } as const, DEFAULT_SOMBRERO as Sombrero)
const bigote = atom({ plugin: 'chisme', key: 'bigote' } as const, DEFAULT_BIGOTE as Bigote)

export const PANE_ID = 'chisme'

const USAGE = [
  'Usage: /chisme. With no argument it opens the settings pane.',
  '       /chisme on|off|toggle. Sets or toggles the chat view.',
  '       /chisme help. Prints this usage.',
  '       /chisme theme [<name>|next|random]. With no name it lists the themes.',
  '       /chisme style [<name>|auto|next|random]. With no name it lists the bubble styles.',
  '       /chisme base [auto|dark|light]. With no name it shows the base and what auto resolved to.',
  '       /chisme writing [<name>|next]. With no name it lists the typing bubble designs.',
  "       /chisme sombrero [<name>|next]. With no name it lists the welcome logo's hats.",
  "       /chisme bigote [<name>|next]. With no name it lists the welcome logo's moustaches.",
].join('\n')

/** What `/chisme <args>` asks for. */
export type ChatCommand =
  | { kind: 'pane' }
  | { kind: 'toggle'; isOff: boolean | null }
  | { kind: 'themes' }
  | { kind: 'theme'; name: string }
  | { kind: 'styles' }
  | { kind: 'style'; name: string }
  | { kind: 'bases' }
  | { kind: 'base'; name: string }
  | { kind: 'writings' }
  | { kind: 'writing'; name: string }
  | { kind: 'sombreros' }
  | { kind: 'sombrero'; name: string }
  | { kind: 'bigotes' }
  | { kind: 'bigote'; name: string }
  | { kind: 'usage' }

export const parseChat = (args: string): ChatCommand => {
  const [word = '', name, ...rest] = args.trim().toLowerCase().split(/\s+/)

  if (word === '') {
    return { kind: 'pane' }
  }

  if (word === 'toggle') {
    return { kind: 'toggle', isOff: null }
  }

  if (word === 'on' || word === 'off') {
    return { kind: 'toggle', isOff: word === 'off' }
  }

  if ((word === 'theme' || word === 'themes') && rest.length === 0) {
    return name === undefined ? { kind: 'themes' } : { kind: 'theme', name }
  }

  if ((word === 'style' || word === 'styles') && rest.length === 0) {
    return name === undefined ? { kind: 'styles' } : { kind: 'style', name }
  }

  if (word === 'base' && rest.length === 0) {
    return name === undefined ? { kind: 'bases' } : { kind: 'base', name }
  }

  if (word === 'writing' && rest.length === 0) {
    return name === undefined ? { kind: 'writings' } : { kind: 'writing', name }
  }

  if (word === 'sombrero' && rest.length === 0) {
    return name === undefined ? { kind: 'sombreros' } : { kind: 'sombrero', name }
  }

  if (word === 'bigote' && rest.length === 0) {
    return name === undefined ? { kind: 'bigotes' } : { kind: 'bigote', name }
  }

  return { kind: 'usage' }
}

const withoutAccents = (word: string): string => word.normalize('NFD').replace(/\p{M}/gu, '')

/** The list /chisme sombrero or /chisme bigote prints, the current one marked. */
export const outfitList = (part: 'sombrero' | 'bigote', names: readonly string[], current: string): string =>
  [
    part === 'sombrero'
      ? "Sombreros for the welcome logo's Claude (/chisme sombrero <name> or next; both ninguno: the plain logo):"
      : "Bigotes for the welcome logo's Claude (/chisme bigote <name> or next; both ninguno: the plain logo):",
    '',
    ...names.map(name => {
      const blurb = OUTFIT_BLURBS[name as Sombrero | Bigote]

      return name === current ? `- **${name}** (current): ${blurb}` : `- ${name}: ${blurb}`
    }),
  ].join('\n')

/** The sombrero or bigote a word lands on, accents optional (clasico is clásico), or null for an unknown word. */
export const pickOutfit = <T extends string>(word: string, names: readonly T[], current: T): T | null => {
  if (word === 'next') {
    return nextOf(names, current) as T
  }

  return names.find(name => withoutAccents(name) === withoutAccents(word)) ?? null
}

/** What a sombrero or bigote choice prints: `Sombrero: alto. A tall crown.`, `none` for ninguno. */
const outfitLine = (part: string, chosen: Sombrero | Bigote, none: string): string => {
  const blurb = OUTFIT_BLURBS[chosen]
  const said = chosen === 'ninguno' ? none : `${blurb.charAt(0).toUpperCase()}${blurb.slice(1)}`

  return `${part}: ${chosen}. ${said}.`
}

/** What /chisme base prints: the choice marked, auto saying what it resolved to. */
export const baseList = (chosen: string, detected: Base): string =>
  [
    'Base: the terminal background the colours are tuned for (/chisme base <name>):',
    '',
    ...BASE_NAMES.map(name => {
      const blurb =
        name === AUTO_BASE ? `follows Claude Code's theme, ${detected} now` : `colours for a ${name} terminal`

      return name === chosen ? `- **${name}** (current): ${blurb}` : `- ${name}: ${blurb}`
    }),
  ].join('\n')

/** The choice a `/chisme base <word>` lands on, or null for an unknown word. */
export const pickBase = (word: string): string | null => (isBaseChoice(word) ? word : null)

/** The list /chisme writing prints, the current design marked. */
export const writingList = (current: string): string =>
  [
    'Typing bubble designs (/chisme writing <name> or next; a click on the bubble moves to the next):',
    '',
    ...WRITING_DESIGNS.map(name =>
      name === current
        ? `- **${name}** (current): ${writingBlurb(name)}`
        : `- ${name}: ${writingBlurb(name)}`,
    ),
  ].join('\n')

/** The design a `/chisme writing <word>` lands on, or null for an unknown word. */
export const pickWriting = (word: string, current: string): WritingDesign | null => {
  if (word === 'next') {
    return nextWriting(isWritingDesign(current) ? current : DEFAULT_WRITING)
  }

  return isWritingDesign(word) ? word : null
}

/** The theme list /chisme theme prints, the current one marked. */
export const themeList = (current: string): string =>
  [
    'Themes (/chisme theme <name>, next or random):',
    '',
    ...THEME_NAMES.map(name =>
      name === current
        ? `- **${name}** (current): ${themeBlurb(name)}`
        : `- ${name}: ${themeBlurb(name)}`,
    ),
  ].join('\n')

/** The style list /chisme style prints: the chosen one marked, auto saying what it gives. */
export const styleList = (chosen: string, themeName: string): string =>
  [
    'Bubble styles (/chisme style <name>, auto, next or random):',
    '',
    chosen === AUTO_STYLE
      ? `- **auto** (current): the theme's own, ${themeStyle(themeName)} for ${themeName}`
      : `- auto: the theme's own, ${themeStyle(themeName)} for ${themeName}`,
    ...STYLE_NAMES.map(name =>
      name === chosen
        ? `- **${name}** (current): ${styleBlurb(name)}`
        : `- ${name}: ${styleBlurb(name)}`,
    ),
  ].join('\n')

/** The style a `/chisme style <word>` lands on, or null for an unknown word. */
export const pickStyle = (word: string, current: string, roll: number): string | null => {
  const names = [AUTO_STYLE, ...STYLE_NAMES]

  if (word === 'next') {
    return nextOf(names, current)
  }

  if (word === 'random') {
    return randomOf(STYLE_NAMES, current, roll)
  }

  return word === AUTO_STYLE || isStyle(word) ? word : null
}

/** The theme a `/chisme theme <word>` lands on, or null for an unknown word. */
export const pickTheme = (word: string, current: string, roll: number): string | null => {
  if (word === 'next') {
    return nextTheme(current)
  }

  if (word === 'random') {
    return randomTheme(current, roll)
  }

  return isTheme(word) ? word : null
}

/** What a choice made with applyChoice comes to: whether it took, and the line to print. */
export type ChoiceResult = { isApplied: boolean; text: string }

/** The things /chisme sets, by the subcommand that sets them (`power` is on/off/toggle). */
export type ChoiceKind = 'theme' | 'style' | 'base' | 'writing' | 'sombrero' | 'bigote' | 'power'

/**
 * Sets one choice the way its /chisme subcommand does: the same state write,
 * the same store write. `word` is what follows the subcommand; `roll` in [0, 1)
 * picks for `random`. An unknown word changes nothing and says what is valid.
 */
export async function applyChoice(
  $: EngineInterface,
  settings: Settings,
  kind: ChoiceKind,
  word: string,
  roll: number,
): Promise<ChoiceResult> {
  if (kind === 'power') {
    const wasOff = await read($, isOff)
    const willBeOff = word === 'toggle' ? !wasOff : word === 'off'
    await update($, isOff, () => willBeOff)

    return { isApplied: true, text: willBeOff ? 'Chat view off.' : 'Chat view on.' }
  }

  if (kind === 'theme') {
    const current = await read($, theme)
    const chosen = pickTheme(word, current, roll)

    if (chosen === null) {
      return { isApplied: false, text: `No theme "${word}".\n\n${themeList(current)}` }
    }

    await update($, theme, () => chosen)
    await $.store.set(THEME_KEY, chosen)
    const look = await lookOf($, settings)

    return { isApplied: true, text: `Theme: ${chosen}. ${themeBlurb(chosen)}; ${look.style} bubbles.` }
  }

  if (kind === 'base') {
    const current = await read($, baseChoice)
    const chosen = pickBase(word)

    if (chosen === null) {
      return { isApplied: false, text: `No base "${word}".\n\n${baseList(current, await read($, detectedBase))}` }
    }

    await update($, baseChoice, () => chosen)
    await $.store.set(BASE_KEY, chosen)
    const base = resolveBase(chosen, await read($, detectedBase))

    return {
      isApplied: true,
      text:
        chosen === AUTO_BASE
          ? `Base: auto, ${base} (Claude Code's theme).`
          : `Base: ${chosen}. Colours for a ${chosen} terminal.`,
    }
  }

  if (kind === 'writing') {
    const current = await read($, writing)
    const chosen = pickWriting(word, current)

    if (chosen === null) {
      return { isApplied: false, text: `No typing bubble design "${word}".\n\n${writingList(current)}` }
    }

    await update($, writing, () => chosen)
    await $.store.set(WRITING_KEY, chosen)

    return { isApplied: true, text: `Typing bubble: ${chosen}. ${writingBlurb(chosen)}.` }
  }

  if (kind === 'sombrero') {
    const current = await read($, sombrero)
    const chosen = pickOutfit(word, SOMBREROS, current)

    if (chosen === null) {
      return { isApplied: false, text: `No sombrero "${word}".\n\n${outfitList('sombrero', SOMBREROS, current)}` }
    }

    await update($, sombrero, () => chosen)
    await $.store.set(SOMBRERO_KEY, chosen)

    return { isApplied: true, text: outfitLine('Sombrero', chosen, 'No hat') }
  }

  if (kind === 'bigote') {
    const current = await read($, bigote)
    const chosen = pickOutfit(word, BIGOTES, current)

    if (chosen === null) {
      return { isApplied: false, text: `No bigote "${word}".\n\n${outfitList('bigote', BIGOTES, current)}` }
    }

    await update($, bigote, () => chosen)
    await $.store.set(BIGOTE_KEY, chosen)

    return { isApplied: true, text: outfitLine('Bigote', chosen, 'No moustache') }
  }

  const current = await read($, bubbleStyle)
  const chosen = pickStyle(word, current, roll)

  if (chosen === null) {
    return { isApplied: false, text: `No bubble style "${word}".\n\n${styleList(current, await read($, theme))}` }
  }

  await update($, bubbleStyle, () => chosen)
  await $.store.set(STYLE_KEY, chosen)
  const look = await lookOf($, settings)

  return {
    isApplied: true,
    text:
      chosen === AUTO_STYLE
        ? `Bubble style: auto, ${look.style} for ${look.theme}.`
        : `Bubble style: ${chosen}. ${styleBlurb(chosen)}.`,
  }
}

/** `/chisme` and its subcommands: the settings pane, the view on or off, the theme, bubble style, base, typing design and logo outfit. */
export function registerChatCommand(on: On, { settings }: Context) {
  on('command.run', { command: 'chisme' }, async ($, e) => {
    const wanted = parseChat(e.args)

    if (wanted.kind === 'pane') {
      const opened = await $.ui.open({
        id: PANE_ID,
        title: 'chisme',
        focus: true,
        closeOnEscape: true,
        // The terminal's own background, not Claude Code's theme fill, so the pane matches the transcript.
        backgroundColor: 'transparent',
        columns: 44,
        rows: 18,
      })

      return {
        text: opened.isPlaced
          ? 'chisme settings opened: ↑↓ move, ←→ change, esc or q close.'
          : `The settings pane could not open (${opened.reason}). /chisme help lists the subcommands.`,
      }
    }

    if (wanted.kind === 'usage') {
      return { text: USAGE }
    }

    if (wanted.kind === 'themes') {
      return { text: themeList(await read($, theme)) }
    }

    if (wanted.kind === 'styles') {
      return { text: styleList(await read($, bubbleStyle), await read($, theme)) }
    }

    if (wanted.kind === 'bases') {
      return { text: baseList(await read($, baseChoice), await read($, detectedBase)) }
    }

    if (wanted.kind === 'writings') {
      return { text: writingList(await read($, writing)) }
    }

    if (wanted.kind === 'sombreros') {
      return { text: outfitList('sombrero', SOMBREROS, await read($, sombrero)) }
    }

    if (wanted.kind === 'bigotes') {
      return { text: outfitList('bigote', BIGOTES, await read($, bigote)) }
    }

    if (wanted.kind === 'toggle') {
      return { text: (await applyChoice($, settings, 'power', wanted.isOff === null ? 'toggle' : wanted.isOff ? 'off' : 'on', 0)).text }
    }

    return { text: (await applyChoice($, settings, wanted.kind, wanted.name, Math.random())).text }
  })
}
