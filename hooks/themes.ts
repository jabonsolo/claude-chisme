import type { Settings, Speaker } from './settings'

/** The border styles a terminal Box draws. */
export type BorderStyle = 'round' | 'single' | 'double' | 'bold' | 'classic' | 'dashed'

export type Labels = { user: string; claude: string; agent: string }

/** The shape a message is drawn in, apart from its colours. */
export type BubbleStyle = 'card' | 'tail' | 'pill' | 'bar' | 'shadow' | 'log'

const STYLE_BLURBS: Record<BubbleStyle, string> = {
  card: 'bordered card, name in the top border, raised edge',
  tail: 'speech bubble with a tail under the speaker\'s corner',
  pill: 'borderless filled block with rounded half-block caps',
  bar: 'Slack-style: a coloured bar, a bold name line, no box',
  shadow: 'bordered window with a ░ drop shadow',
  log: 'IRC log: name then text on the same line, no box',
}

/** Style names in the order /chisme style lists and cycles them. */
export const STYLE_NAMES = Object.keys(STYLE_BLURBS) as BubbleStyle[]

/** Follow the theme's own style. */
export const AUTO_STYLE = 'auto'

export const isStyle = (name: unknown): name is BubbleStyle =>
  typeof name === 'string' && (STYLE_NAMES as string[]).includes(name)

export const styleBlurb = (name: string): string =>
  isStyle(name) ? STYLE_BLURBS[name] : 'whatever the theme brings'

/** What a theme decides: colours, glyphs, names, borders and the spinner's words. */
type Palette = {
  blurb: string
  user: Speaker
  claude: Speaker
  agent: Speaker
  labels: Labels
  border: BorderStyle
  /** The theme's own bubble style, used while /chisme style is auto. */
  style: BubbleStyle
  /** Draw the one-cell raised edge under and beside each bubble. */
  isRaised: boolean
  codeBackground: string
  noticeColor: string
  toolColor: string
  /** What failed or wasn't run, in a folded row. */
  warnColor: string
  diffAdded: string
  diffRemoved: string
  spinner: { typing: string; working: string }
}

/** Everything a row is drawn with: the /config layout and the theme's look. */
export type Look = Settings & Omit<Palette, 'blurb'> & { theme: string }

export const DEFAULT_THEME = 'classic'

const CLASSIC_LABELS: Labels = { user: 'You', claude: 'Claude', agent: 'Agent' }

const CLASSIC_EXTRAS = {
  labels: CLASSIC_LABELS,
  border: 'round',
  style: 'card',
  isRaised: true,
  warnColor: '#d7a65f',
  diffAdded: '#8fbf7f',
  diffRemoved: '#d98c8c',
  spinner: { typing: 'Claude is typing', working: 'Claude is working' },
} as const

/** Every theme but classic, which takes its colours from /config. */
const PALETTES: Record<string, Palette> = {
  neon: {
    blurb: 'synthwave: hot pink and cyan on midnight, bold borders',
    user: { color: '#ff4fd8', fill: '#2a0f2e', avatar: '✦' },
    claude: { color: '#2de2e6', fill: '#0b1d2a', avatar: '◈' },
    agent: { color: '#f9c80e', fill: '#2a2208', avatar: '◆' },
    labels: CLASSIC_LABELS,
    border: 'bold',
    style: 'shadow',
    isRaised: true,
    codeBackground: '#1b1030',
    noticeColor: '#8a5cf6',
    toolColor: '#2de2e6',
    warnColor: '#ff9e3d',
    diffAdded: '#72f1b8',
    diffRemoved: '#fe4450',
    spinner: { typing: 'Claude is jacking in', working: 'Claude is overclocking' },
  },
  phosphor: {
    blurb: 'green-screen CRT: flat frames, shell prompts, amber errors',
    user: { color: '#7dff9a', fill: '#04210f', avatar: '>' },
    claude: { color: '#33ff66', fill: '#061a0c', avatar: '$' },
    agent: { color: '#b8ff5c', fill: '#0f1f05', avatar: '&' },
    labels: { user: 'you@tty', claude: 'claude@tty', agent: 'agent@tty' },
    border: 'single',
    style: 'bar',
    isRaised: false,
    codeBackground: '#0a2a12',
    noticeColor: '#1f9e3f',
    toolColor: '#33ff66',
    warnColor: '#ffb000',
    diffAdded: '#33ff66',
    diffRemoved: '#ff5555',
    spinner: { typing: 'claude is compiling', working: 'claude is executing' },
  },
  sakura: {
    blurb: 'cherry blossom pinks and lilac',
    user: { color: '#ff8fab', fill: '#3a1d29', avatar: '❀' },
    claude: { color: '#ffc2d1', fill: '#2d2026', avatar: '✿' },
    agent: { color: '#c9a7eb', fill: '#2a2236', avatar: '❁' },
    labels: CLASSIC_LABELS,
    border: 'round',
    style: 'pill',
    isRaised: true,
    codeBackground: '#3b2a33',
    noticeColor: '#b08a9a',
    toolColor: '#e8a0bf',
    warnColor: '#f4b860',
    diffAdded: '#a8d8a0',
    diffRemoved: '#ff8080',
    spinner: { typing: 'Claude is blooming', working: 'Claude is tending the garden' },
  },
  frost: {
    blurb: 'arctic blues and aurora violet',
    user: { color: '#88c0d0', fill: '#263040', avatar: '❄' },
    claude: { color: '#81a1c1', fill: '#2e3440', avatar: '❅' },
    agent: { color: '#b48ead', fill: '#332c3c', avatar: '✧' },
    labels: CLASSIC_LABELS,
    border: 'round',
    style: 'tail',
    isRaised: true,
    codeBackground: '#3b4252',
    noticeColor: '#4c566a',
    toolColor: '#8fbcbb',
    warnColor: '#ebcb8b',
    diffAdded: '#a3be8c',
    diffRemoved: '#bf616a',
    spinner: { typing: 'Claude is thawing', working: 'Claude is carving ice' },
  },
  ember: {
    blurb: 'campfire oranges and embers',
    user: { color: '#ffb347', fill: '#2e1d0e', avatar: '◍' },
    claude: { color: '#ff6b35', fill: '#2a140c', avatar: '✹' },
    agent: { color: '#e0c068', fill: '#29220f', avatar: '⁂' },
    labels: CLASSIC_LABELS,
    border: 'round',
    style: 'pill',
    isRaised: true,
    codeBackground: '#3a2418',
    noticeColor: '#8a6a50',
    toolColor: '#ff8c42',
    warnColor: '#ffd166',
    diffAdded: '#a7c957',
    diffRemoved: '#e63946',
    spinner: { typing: 'Claude is stoking the fire', working: 'Claude is forging' },
  },
  noir: {
    blurb: 'black and white film, double frames, one red for trouble',
    user: { color: '#e0e0e0', fill: '#1c1c1c', avatar: '■' },
    claude: { color: '#ffffff', fill: '#2a2a2a', avatar: '□' },
    agent: { color: '#9e9e9e', fill: '#222222', avatar: '▪' },
    labels: { user: 'YOU', claude: 'CLAUDE', agent: 'AGENT' },
    border: 'double',
    style: 'shadow',
    isRaised: true,
    codeBackground: '#333333',
    noticeColor: '#757575',
    toolColor: '#bdbdbd',
    warnColor: '#e53935',
    diffAdded: '#cfcfcf',
    diffRemoved: '#e53935',
    spinner: { typing: 'Claude is brooding', working: 'Claude is on the case' },
  },
  irc: {
    blurb: 'a 1999 chat room: no fills, +--+ frames, <nicks> with modes',
    user: { color: '#5fafff', fill: undefined, avatar: '+' },
    claude: { color: '#d7af5f', fill: undefined, avatar: '@' },
    agent: { color: '#87d787', fill: undefined, avatar: '%' },
    labels: { user: '<you>', claude: '<claude>', agent: '<agent>' },
    border: 'classic',
    style: 'log',
    isRaised: false,
    codeBackground: '#262626',
    noticeColor: '#808080',
    toolColor: '#5fafaf',
    warnColor: '#ff875f',
    diffAdded: '#87d787',
    diffRemoved: '#ff5f5f',
    spinner: { typing: 'claude is typing', working: 'claude is running /exec' },
  },
}

/** Theme names in the order /chisme theme lists and cycles them. */
export const THEME_NAMES: readonly string[] = [DEFAULT_THEME, ...Object.keys(PALETTES)]

export const isTheme = (name: unknown): name is string =>
  typeof name === 'string' && THEME_NAMES.includes(name)

export const themeBlurb = (name: string): string =>
  PALETTES[name]?.blurb ?? 'your /config colours (the default)'

/** The style a theme draws in by itself. */
export const themeStyle = (name: string): BubbleStyle => PALETTES[name]?.style ?? CLASSIC_EXTRAS.style

/**
 * The look rows are drawn with; an unknown theme falls back to classic, and
 * a style other than a known one (auto) to the theme's own.
 */
export const resolveLook = (name: string, settings: Settings, style: string = AUTO_STYLE): Look => {
  const palette = PALETTES[name]
  const base =
    palette === undefined
      ? { ...settings, ...CLASSIC_EXTRAS, theme: DEFAULT_THEME }
      : { ...settings, ...withoutBlurb(palette), theme: name }

  return isStyle(style) ? { ...base, style } : base
}

const withoutBlurb = ({ blurb: _blurb, ...look }: Palette): Omit<Palette, 'blurb'> => look

/** The theme after `current`, wrapping round. */
export const nextTheme = (current: string): string => nextOf(THEME_NAMES, current)

/** The name after `current` in `names`, wrapping round. */
export const nextOf = (names: readonly string[], current: string): string =>
  names[(names.indexOf(current) + 1) % names.length] ?? names[0] ?? ''

/** A name in `names` other than `current`, picked by `roll` in [0, 1). */
export const randomOf = (names: readonly string[], current: string, roll: number): string => {
  const others = names.filter(name => name !== current)

  return others[Math.floor(roll * others.length) % others.length] ?? names[0] ?? ''
}

/** A theme other than `current`, picked by `roll` in [0, 1). */
export const randomTheme = (current: string, roll: number): string =>
  randomOf(THEME_NAMES, current, roll)
