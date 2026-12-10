import { DEFAULTS } from './settings'
import type { Settings } from './settings'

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

/** Which kind of terminal background the colours are tuned for. */
export type Base = 'dark' | 'light'

/** Follow Claude Code's own theme. */
export const AUTO_BASE = 'auto'

/** Base choices in the order /chisme base lists them. */
export const BASE_NAMES: readonly string[] = [AUTO_BASE, 'dark', 'light']

export const isBaseChoice = (name: unknown): name is string =>
  typeof name === 'string' && BASE_NAMES.includes(name)

/** A Claude Code theme value ("light", "light-ansi", "dark-daltonized", ...) as a base. */
export const baseOfTheme = (value: unknown): Base =>
  typeof value === 'string' && value.startsWith('light') ? 'light' : 'dark'

/** The base to draw for: a chosen one, or (auto) the one Claude Code's theme gives. */
export const resolveBase = (choice: string, detected: Base): Base =>
  choice === 'light' || choice === 'dark' ? choice : detected

/** A speaker's border colour and bubble fill (none: the terminal's own). */
type SpeakerColours = { color: string; fill: string | undefined }

/** Every colour of a theme for one base. */
type Colours = {
  user: SpeakerColours
  claude: SpeakerColours
  agent: SpeakerColours
  codeBackground: string
  noticeColor: string
  /** The fill behind a notice row (tool, diff chip, task, command), its own surface. */
  noticeFill: string
  toolColor: string
  /** What failed or wasn't run, in a folded row. */
  warnColor: string
  diffAdded: string
  diffRemoved: string
}

/** What both bases share: glyphs, names, borders, the bubble style and the spinner's words. */
type Traits = {
  labels: Labels
  border: BorderStyle
  /** The theme's own bubble style, used while /chisme style is auto. */
  style: BubbleStyle
  /** Draw the one-cell raised edge under and beside each bubble. */
  isRaised: boolean
  spinner: { typing: string; working: string }
}

/** What a theme decides: its traits, its avatars, and its colours for a dark and a light terminal. */
type Palette = Traits & {
  blurb: string
  avatars: { user: string; claude: string; agent: string }
  dark: Colours
  light: Colours
}

/** Everything a row is drawn with: the /config layout and the theme's look. */
export type Look = Settings &
  Traits &
  Pick<Colours, 'warnColor' | 'noticeFill' | 'diffAdded' | 'diffRemoved'> & { theme: string; base: Base }

export const DEFAULT_THEME = 'classic'

const CLASSIC_LABELS: Labels = { user: 'You', claude: 'Claude', agent: 'Agent' }

const CLASSIC_TRAITS: Traits = {
  labels: CLASSIC_LABELS,
  border: 'round',
  style: 'card',
  isRaised: true,
  spinner: { typing: 'Claude is typing', working: 'Claude is working' },
}

const CLASSIC_DARK_EXTRAS = { noticeFill: '#262b33', warnColor: '#d7a65f', diffAdded: '#8fbf7f', diffRemoved: '#d98c8c' }

/** Classic on a light terminal: /config's own values win, an untouched default is swapped for these. */
const CLASSIC_LIGHT: Colours = {
  user: { color: DEFAULTS.user.color, fill: '#dbe8f7' },
  claude: { color: DEFAULTS.claude.color, fill: '#f5e6dc' },
  agent: { color: DEFAULTS.agent.color, fill: '#e8e0f3' },
  codeBackground: '#e6e9ee',
  noticeColor: '#5c6676',
  noticeFill: '#eef1f5',
  toolColor: '#2f7f81',
  warnColor: '#8a5a00',
  diffAdded: '#2e6b25',
  diffRemoved: '#a12d2d',
}

/** `chosen` from /config, unless it is still the dark default: then `light`. */
const keepOrLight = <T>(chosen: T, dark: T, light: T): T => (chosen === dark ? light : chosen)

/** Classic's colours: /config's, with its untouched dark defaults replaced on a light base. */
const classicColours = (settings: Settings, base: Base): Colours => {
  if (base === 'dark') {
    return {
      user: settings.user,
      claude: settings.claude,
      agent: settings.agent,
      codeBackground: settings.codeBackground,
      noticeColor: settings.noticeColor,
      toolColor: settings.toolColor,
      ...CLASSIC_DARK_EXTRAS,
    }
  }

  const speaker = (key: 'user' | 'claude' | 'agent'): SpeakerColours => ({
    color: settings[key].color,
    fill: keepOrLight(settings[key].fill, DEFAULTS[key].fill, CLASSIC_LIGHT[key].fill),
  })

  return {
    ...CLASSIC_LIGHT,
    user: speaker('user'),
    claude: speaker('claude'),
    agent: speaker('agent'),
    codeBackground: keepOrLight(settings.codeBackground, DEFAULTS.codeBackground, CLASSIC_LIGHT.codeBackground),
    noticeColor: keepOrLight(settings.noticeColor, DEFAULTS.noticeColor, CLASSIC_LIGHT.noticeColor),
    toolColor: keepOrLight(settings.toolColor, DEFAULTS.toolColor, CLASSIC_LIGHT.toolColor),
  }
}

/** Every theme but classic, which takes its colours from /config. */
const PALETTES: Record<string, Palette> = {
  neon: {
    blurb: 'synthwave: hot pink and cyan on midnight, bold borders',
    avatars: { user: '✦', claude: '◈', agent: '◆' },
    labels: CLASSIC_LABELS,
    border: 'bold',
    style: 'shadow',
    isRaised: true,
    spinner: { typing: 'Claude is jacking in', working: 'Claude is overclocking' },
    dark: {
      user: { color: '#ff4fd8', fill: '#2a0f2e' },
      claude: { color: '#2de2e6', fill: '#0b1d2a' },
      agent: { color: '#f9c80e', fill: '#2a2208' },
      codeBackground: '#1b1030',
      noticeColor: '#8a5cf6',
      noticeFill: '#150c26',
      toolColor: '#2de2e6',
      warnColor: '#ff9e3d',
      diffAdded: '#72f1b8',
      diffRemoved: '#fe4450',
    },
    light: {
      user: { color: '#a8008a', fill: '#fbe3f6' },
      claude: { color: '#00676f', fill: '#dcf5f6' },
      agent: { color: '#6e5000', fill: '#fff4c9' },
      codeBackground: '#ece3fa',
      noticeColor: '#6a3fd0',
      noticeFill: '#f3edfc',
      toolColor: '#00707a',
      warnColor: '#a34a00',
      diffAdded: '#00794a',
      diffRemoved: '#c4001a',
    },
  },
  phosphor: {
    blurb: 'green-screen CRT: flat frames, shell prompts, amber errors',
    avatars: { user: '>', claude: '$', agent: '&' },
    labels: { user: 'you@tty', claude: 'claude@tty', agent: 'agent@tty' },
    border: 'single',
    style: 'bar',
    isRaised: false,
    spinner: { typing: 'claude is compiling', working: 'claude is executing' },
    dark: {
      user: { color: '#7dff9a', fill: '#04210f' },
      claude: { color: '#33ff66', fill: '#061a0c' },
      agent: { color: '#b8ff5c', fill: '#0f1f05' },
      codeBackground: '#0a2a12',
      noticeColor: '#1f9e3f',
      noticeFill: '#0c2414',
      toolColor: '#33ff66',
      warnColor: '#ffb000',
      diffAdded: '#33ff66',
      diffRemoved: '#ff5555',
    },
    light: {
      user: { color: '#7a4a00', fill: '#f6ecd2' },
      claude: { color: '#7d4b00', fill: '#fbf3dc' },
      agent: { color: '#5c5a00', fill: '#f1efc9' },
      codeBackground: '#eee4c6',
      noticeColor: '#8a6a30',
      noticeFill: '#f7efdb',
      toolColor: '#8a5200',
      warnColor: '#a33b00',
      diffAdded: '#2f6b1f',
      diffRemoved: '#b3261e',
    },
  },
  sakura: {
    blurb: 'cherry blossom pinks and lilac',
    avatars: { user: '❀', claude: '✿', agent: '❁' },
    labels: CLASSIC_LABELS,
    border: 'round',
    style: 'pill',
    isRaised: true,
    spinner: { typing: 'Claude is blooming', working: 'Claude is tending the garden' },
    dark: {
      user: { color: '#ff8fab', fill: '#3a1d29' },
      claude: { color: '#ffc2d1', fill: '#2d2026' },
      agent: { color: '#c9a7eb', fill: '#2a2236' },
      codeBackground: '#3b2a33',
      noticeColor: '#b08a9a',
      noticeFill: '#33232b',
      toolColor: '#e8a0bf',
      warnColor: '#f4b860',
      diffAdded: '#a8d8a0',
      diffRemoved: '#ff8080',
    },
    light: {
      user: { color: '#a3234f', fill: '#fde4ec' },
      claude: { color: '#9c3a5c', fill: '#fff0f4' },
      agent: { color: '#6b3fa0', fill: '#efe6fa' },
      codeBackground: '#f6e6ed',
      noticeColor: '#7a5566',
      noticeFill: '#f9edf1',
      toolColor: '#a8325f',
      warnColor: '#8a5200',
      diffAdded: '#2e6b2e',
      diffRemoved: '#b3261e',
    },
  },
  frost: {
    blurb: 'arctic blues and aurora violet',
    avatars: { user: '❄', claude: '❅', agent: '✧' },
    labels: CLASSIC_LABELS,
    border: 'round',
    style: 'tail',
    isRaised: true,
    spinner: { typing: 'Claude is thawing', working: 'Claude is carving ice' },
    dark: {
      user: { color: '#88c0d0', fill: '#263040' },
      claude: { color: '#81a1c1', fill: '#2e3440' },
      agent: { color: '#b48ead', fill: '#332c3c' },
      codeBackground: '#3b4252',
      noticeColor: '#6f7a93',
      noticeFill: '#2a303c',
      toolColor: '#8fbcbb',
      warnColor: '#ebcb8b',
      diffAdded: '#a3be8c',
      diffRemoved: '#d9777f',
    },
    light: {
      user: { color: '#1f6f8b', fill: '#dcecf6' },
      claude: { color: '#2f5f94', fill: '#e8f0f8' },
      agent: { color: '#6f4a8e', fill: '#ece6f4' },
      codeBackground: '#e3eaf2',
      noticeColor: '#4c566a',
      noticeFill: '#e9eff6',
      toolColor: '#26707a',
      warnColor: '#8a5f00',
      diffAdded: '#386a1f',
      diffRemoved: '#a82a35',
    },
  },
  ember: {
    blurb: 'campfire oranges and embers',
    avatars: { user: '◍', claude: '✹', agent: '⁂' },
    labels: CLASSIC_LABELS,
    border: 'round',
    style: 'pill',
    isRaised: true,
    spinner: { typing: 'Claude is stoking the fire', working: 'Claude is forging' },
    dark: {
      user: { color: '#ffb347', fill: '#2e1d0e' },
      claude: { color: '#ff6b35', fill: '#2a140c' },
      agent: { color: '#e0c068', fill: '#29220f' },
      codeBackground: '#3a2418',
      noticeColor: '#8a6a50',
      noticeFill: '#33201a',
      toolColor: '#ff8c42',
      warnColor: '#ffd166',
      diffAdded: '#a7c957',
      diffRemoved: '#f0606b',
    },
    light: {
      user: { color: '#8a4a00', fill: '#ffe8cc' },
      claude: { color: '#a6340a', fill: '#ffe1d4' },
      agent: { color: '#6b5200', fill: '#fbf0c8' },
      codeBackground: '#f7e5d8',
      noticeColor: '#7a5a40',
      noticeFill: '#faece2',
      toolColor: '#a34a00',
      warnColor: '#8f5700',
      diffAdded: '#3d6a12',
      diffRemoved: '#b3001b',
    },
  },
  noir: {
    blurb: 'black and white film, double frames, one red for trouble',
    avatars: { user: '■', claude: '□', agent: '▪' },
    labels: { user: 'YOU', claude: 'CLAUDE', agent: 'AGENT' },
    border: 'double',
    style: 'shadow',
    isRaised: true,
    spinner: { typing: 'Claude is brooding', working: 'Claude is on the case' },
    dark: {
      user: { color: '#e0e0e0', fill: '#1c1c1c' },
      claude: { color: '#ffffff', fill: '#2a2a2a' },
      agent: { color: '#9e9e9e', fill: '#222222' },
      codeBackground: '#333333',
      noticeColor: '#757575',
      noticeFill: '#262626',
      toolColor: '#bdbdbd',
      warnColor: '#ef5350',
      diffAdded: '#cfcfcf',
      diffRemoved: '#ef5350',
    },
    light: {
      user: { color: '#1a1a1a', fill: '#e6e6e6' },
      claude: { color: '#000000', fill: '#f2f2f2' },
      agent: { color: '#4d4d4d', fill: '#eaeaea' },
      codeBackground: '#dcdcdc',
      noticeColor: '#5a5a5a',
      noticeFill: '#e0e0e0',
      toolColor: '#404040',
      warnColor: '#b71c1c',
      diffAdded: '#333333',
      diffRemoved: '#b71c1c',
    },
  },
  irc: {
    blurb: 'a 1999 chat room: no fills, +--+ frames, <nicks> with modes',
    avatars: { user: '+', claude: '@', agent: '%' },
    labels: { user: '<you>', claude: '<claude>', agent: '<agent>' },
    border: 'classic',
    style: 'log',
    isRaised: false,
    spinner: { typing: 'claude is typing', working: 'claude is running /exec' },
    dark: {
      user: { color: '#5fafff', fill: undefined },
      claude: { color: '#d7af5f', fill: undefined },
      agent: { color: '#87d787', fill: undefined },
      codeBackground: '#262626',
      noticeColor: '#808080',
      noticeFill: '#2b2b2b',
      toolColor: '#5fafaf',
      warnColor: '#ff875f',
      diffAdded: '#87d787',
      diffRemoved: '#ff5f5f',
    },
    light: {
      user: { color: '#0050a0', fill: undefined },
      claude: { color: '#7a5200', fill: undefined },
      agent: { color: '#1f6b1f', fill: undefined },
      codeBackground: '#e8e8e8',
      noticeColor: '#666666',
      noticeFill: '#eeeeee',
      toolColor: '#1f6b6b',
      warnColor: '#a33b00',
      diffAdded: '#1f6b1f',
      diffRemoved: '#b3261e',
    },
  },
}

/** Theme names in the order /chisme theme lists and cycles them. */
export const THEME_NAMES: readonly string[] = [DEFAULT_THEME, ...Object.keys(PALETTES)]

export const isTheme = (name: unknown): name is string =>
  typeof name === 'string' && THEME_NAMES.includes(name)

export const themeBlurb = (name: string): string =>
  PALETTES[name]?.blurb ?? 'your /config colours (the default)'

/** The style a theme draws in by itself. */
export const themeStyle = (name: string): BubbleStyle => PALETTES[name]?.style ?? CLASSIC_TRAITS.style

/**
 * The look rows are drawn with; an unknown theme falls back to classic, and
 * a style other than a known one (auto) to the theme's own.
 */
export const resolveLook = (
  name: string,
  settings: Settings,
  style: string = AUTO_STYLE,
  base: Base = 'dark',
): Look => {
  const palette = PALETTES[name]
  const traits = palette ?? CLASSIC_TRAITS
  const colours = palette === undefined ? classicColours(settings, base) : palette[base]
  const avatars = palette?.avatars ?? {
    user: settings.user.avatar,
    claude: settings.claude.avatar,
    agent: settings.agent.avatar,
  }
  const look: Look = {
    ...settings,
    labels: traits.labels,
    border: traits.border,
    style: traits.style,
    isRaised: traits.isRaised,
    spinner: traits.spinner,
    user: { ...colours.user, avatar: avatars.user },
    claude: { ...colours.claude, avatar: avatars.claude },
    agent: { ...colours.agent, avatar: avatars.agent },
    codeBackground: colours.codeBackground,
    noticeColor: colours.noticeColor,
    noticeFill: colours.noticeFill,
    toolColor: colours.toolColor,
    warnColor: colours.warnColor,
    diffAdded: colours.diffAdded,
    diffRemoved: colours.diffRemoved,
    theme: palette === undefined ? DEFAULT_THEME : name,
    base,
  }

  return isStyle(style) ? { ...look, style } : look
}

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
