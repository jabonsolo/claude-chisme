import type { PluginOptions } from 'claude-code'

import { BIGOTES, SOMBREROS } from './charro'
import type { Bigote, Sombrero } from './charro'

/** A speaker's border colour, bubble fill (none: the terminal's own) and avatar. */
export type Speaker = { color: string; fill: string | undefined; avatar: string }

export type Settings = {
  user: Speaker
  claude: Speaker
  agent: Speaker
  codeBackground: string
  /** Bar of task notices and command output. */
  noticeColor: string
  /** Bar of folded tool runs. */
  toolColor: string
  /** hidden: finished tool rows draw nothing; compact: one dim line each. */
  toolRows: 'hidden' | 'compact'
  /** Whether subagents draw under a role nickname (The Snoop · Explore). */
  agentNicknames: boolean
  /** The hat on Claude in the welcome logo; ninguno: none. */
  sombrero: Sombrero
  /** Claude's moustache in the welcome logo; ninguno: none. */
  bigote: Bigote
  /** Columns the chat may use; 0 uses the whole terminal. */
  maxWidth: number
  userSide: 'left' | 'right'
  /** Lines a message bubble shows before folding; 0 never folds. */
  foldLines: number
}

export const DEFAULTS = {
  user: { color: 'suggestion', fill: '#1f2d3d', avatar: '◉' },
  claude: { color: 'claude', fill: '#2b2420', avatar: '✻' },
  agent: { color: 'permission', fill: '#2a2438', avatar: '◆' },
  codeBackground: '#3a3f4b',
  noticeColor: '#7a8494',
  toolColor: '#4fa3a5',
  toolRows: 'hidden',
  agentNicknames: true,
  sombrero: 'bordado',
  bigote: 'zapata',
  maxWidth: 0,
  userSide: 'right',
  foldLines: 15,
} satisfies Settings

const MIN_WIDTH = 40

const text = (options: PluginOptions, key: string, fallback: string): string => {
  const value = options[key]

  return typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback
}

const choice = <T extends string>(options: PluginOptions, key: string, choices: readonly T[], fallback: T): T => {
  const value = options[key]

  return choices.find(candidate => candidate === value) ?? fallback
}

const width = (options: PluginOptions): number => {
  const value = Number(options.maxWidth)

  if (!Number.isFinite(value) || value <= 0) {
    return 0
  }

  return Math.max(MIN_WIDTH, Math.floor(value))
}

const lines = (options: PluginOptions): number => {
  const value = Number(options.foldLines ?? DEFAULTS.foldLines)

  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
}

/** The mod's options from /config, with defaults for anything unset or invalid. */
export const readSettings = (options: PluginOptions): Settings => ({
  user: {
    ...DEFAULTS.user,
    color: text(options, 'userColor', DEFAULTS.user.color),
    fill: text(options, 'userFill', DEFAULTS.user.fill),
  },
  claude: {
    ...DEFAULTS.claude,
    color: text(options, 'claudeColor', DEFAULTS.claude.color),
    fill: text(options, 'claudeFill', DEFAULTS.claude.fill),
  },
  agent: {
    ...DEFAULTS.agent,
    color: text(options, 'agentColor', DEFAULTS.agent.color),
    fill: text(options, 'agentFill', DEFAULTS.agent.fill),
  },
  codeBackground: text(options, 'codeBackground', DEFAULTS.codeBackground),
  noticeColor: text(options, 'noticeColor', DEFAULTS.noticeColor),
  toolColor: text(options, 'toolColor', DEFAULTS.toolColor),
  toolRows: options.toolRows === 'compact' ? 'compact' : 'hidden',
  agentNicknames: options.agentNicknames !== 'off',
  sombrero: choice(options, 'sombrero', SOMBREROS, DEFAULTS.sombrero),
  bigote: choice(options, 'bigote', BIGOTES, DEFAULTS.bigote),
  maxWidth: width(options),
  userSide: options.userSide === 'left' ? 'left' : 'right',
  foldLines: lines(options),
})
