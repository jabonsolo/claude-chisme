import { atom, read, update } from 'claude-code'

import { BASE_KEY, lookOf, STYLE_KEY, THEME_KEY, WRITING_KEY } from './state'
import type { Context, On } from './state'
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

const USAGE = [
  'Usage: /chisme [on|off]. With no argument it toggles the chat view.',
  '       /chisme theme [<name>|next|random]. With no name it lists the themes.',
  '       /chisme style [<name>|auto|next|random]. With no name it lists the bubble styles.',
  '       /chisme base [auto|dark|light]. With no name it shows the base and what auto resolved to.',
  '       /chisme writing [<name>|next]. With no name it lists the typing bubble designs.',
].join('\n')

/** What `/chisme <args>` asks for. */
export type ChatCommand =
  | { kind: 'toggle'; isOff: boolean | null }
  | { kind: 'themes' }
  | { kind: 'theme'; name: string }
  | { kind: 'styles' }
  | { kind: 'style'; name: string }
  | { kind: 'bases' }
  | { kind: 'base'; name: string }
  | { kind: 'writings' }
  | { kind: 'writing'; name: string }
  | { kind: 'usage' }

export const parseChat = (args: string): ChatCommand => {
  const [word = '', name, ...rest] = args.trim().toLowerCase().split(/\s+/)

  if (word === '' || word === 'on' || word === 'off') {
    return { kind: 'toggle', isOff: word === '' ? null : word === 'off' }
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

  return { kind: 'usage' }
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

/** `/chisme` and its subcommands: the view on or off, the theme, bubble style and typing design. */
export function registerChatCommand(on: On, { settings }: Context) {
  on('command.run', { command: 'chisme' }, async ($, e) => {
    const wanted = parseChat(e.args)

    if (wanted.kind === 'usage') {
      return { text: USAGE }
    }

    if (wanted.kind === 'themes') {
      return { text: themeList(await read($, theme)) }
    }

    if (wanted.kind === 'theme') {
      const current = await read($, theme)
      const chosen = pickTheme(wanted.name, current, Math.random())

      if (chosen === null) {
        return { text: `No theme "${wanted.name}".\n\n${themeList(current)}` }
      }

      await update($, theme, () => chosen)
      await $.store.set(THEME_KEY, chosen)
      const look = await lookOf($, settings)

      return { text: `Theme: ${chosen}. ${themeBlurb(chosen)}; ${look.style} bubbles.` }
    }

    if (wanted.kind === 'styles') {
      return { text: styleList(await read($, bubbleStyle), await read($, theme)) }
    }

    if (wanted.kind === 'bases') {
      return { text: baseList(await read($, baseChoice), await read($, detectedBase)) }
    }

    if (wanted.kind === 'base') {
      const current = await read($, baseChoice)
      const chosen = pickBase(wanted.name)

      if (chosen === null) {
        return { text: `No base "${wanted.name}".\n\n${baseList(current, await read($, detectedBase))}` }
      }

      await update($, baseChoice, () => chosen)
      await $.store.set(BASE_KEY, chosen)
      const base = resolveBase(chosen, await read($, detectedBase))

      return {
        text:
          chosen === AUTO_BASE
            ? `Base: auto, ${base} (Claude Code's theme).`
            : `Base: ${chosen}. Colours for a ${chosen} terminal.`,
      }
    }

    if (wanted.kind === 'writings') {
      return { text: writingList(await read($, writing)) }
    }

    if (wanted.kind === 'writing') {
      const current = await read($, writing)
      const chosen = pickWriting(wanted.name, current)

      if (chosen === null) {
        return { text: `No typing bubble design "${wanted.name}".\n\n${writingList(current)}` }
      }

      await update($, writing, () => chosen)
      await $.store.set(WRITING_KEY, chosen)

      return { text: `Typing bubble: ${chosen}. ${writingBlurb(chosen)}.` }
    }

    if (wanted.kind === 'style') {
      const current = await read($, bubbleStyle)
      const chosen = pickStyle(wanted.name, current, Math.random())

      if (chosen === null) {
        return { text: `No bubble style "${wanted.name}".\n\n${styleList(current, await read($, theme))}` }
      }

      await update($, bubbleStyle, () => chosen)
      await $.store.set(STYLE_KEY, chosen)
      const look = await lookOf($, settings)

      return {
        text:
          chosen === AUTO_STYLE
            ? `Bubble style: auto, ${look.style} for ${look.theme}.`
            : `Bubble style: ${chosen}. ${styleBlurb(chosen)}.`,
      }
    }

    const wasOff = await read($, isOff)
    const willBeOff = wanted.isOff ?? !wasOff
    await update($, isOff, () => willBeOff)

    return { text: willBeOff ? 'Chat view off.' : 'Chat view on.' }
  })
}
