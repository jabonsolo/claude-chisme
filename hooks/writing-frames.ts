/**
 * The typing bubble's designs, as frames: what each draws at a tick, given
 * how much of the reply has been written so far. Pure, so tests can step them.
 */

/** How bright a run of a frame is drawn: in the speaker's colour, dimmed, or faint. */
export type Tone = 'bright' | 'mid' | 'dim'
export type Run = { text: string; tone: Tone }
export type Line = Run[]

/** `plain` keeps the engine's spinner line, reading "writing…". */
export const WRITING_DESIGNS = ['dots', 'shimmer', 'quill', 'ghost', 'plain'] as const
export type WritingDesign = (typeof WRITING_DESIGNS)[number]
export const DEFAULT_WRITING: WritingDesign = 'dots'

export const isWritingDesign = (value: unknown): value is WritingDesign =>
  typeof value === 'string' && (WRITING_DESIGNS as readonly string[]).includes(value)

export const writingBlurb = (design: WritingDesign): string =>
  ({
    dots: 'messenger typing dots, bouncing',
    shimmer: 'a light sweeping across "Claude is writing"',
    quill: 'a pen and an ink bar that fills as the reply grows',
    ghost: 'faint lines that grow with the reply, shimmering',
    plain: "the engine's spinner line, with time and tokens",
  })[design]

/** Milliseconds between frames. */
export const FRAME_MS = 120

export type FrameInput = {
  design: WritingDesign
  tick: number
  /** Characters of the reply written so far (held back from the transcript). */
  chars: number
  /** Columns the body has inside the bubble. */
  columns: number
}

const SHIMMER_TEXT = 'Claude is writing'
const INK_CELLS = 16
const CHARS_PER_CELL = 60
const GHOST_LINE_CHARS = 80
const GHOST_MAX_LINES = 6
const PENS = ['✎', '✐', '✎', '✏']

const seconds = (tick: number): string => `${Math.floor((tick * FRAME_MS) / 1000)}s`

/** `1.2k` past a thousand, the count itself below. */
export const shortCount = (count: number): string =>
  count >= 1000 ? `${(count / 1000).toFixed(1)}k` : String(count)

/** Three dots, one lifted at a time, left to right, with a beat of rest. */
const dots = (tick: number): Line[] => {
  const lifted = tick % 5
  const runs: Run[] = [0, 1, 2].flatMap(index => [
    { text: index === lifted ? '●' : '•', tone: index === lifted ? 'bright' : 'dim' } as Run,
    { text: index === 2 ? '' : ' ', tone: 'dim' } as Run,
  ])

  return [[...runs, { text: `   ${seconds(tick)}`, tone: 'dim' }]]
}

/** "Claude is writing", a bright spot sweeping over it with a soft edge. */
const shimmer = (tick: number): Line[] => {
  const span = SHIMMER_TEXT.length + 8
  const spot = (tick % span) - 4
  const runs: Run[] = Array.from(SHIMMER_TEXT).map((char, index) => {
    const distance = Math.abs(index - spot)
    const tone: Tone = distance === 0 ? 'bright' : distance <= 2 ? 'mid' : 'dim'

    return { text: char, tone }
  })
  const trail = '.'.repeat(Math.floor(tick / 4) % 4).padEnd(3, ' ')

  return [[...runs, { text: trail, tone: 'mid' }]]
}

/** A pen that wobbles, and an ink bar that fills a cell per 60 characters. */
const quill = (tick: number, chars: number): Line[] => {
  const filled = Math.min(INK_CELLS, Math.ceil(chars / CHARS_PER_CELL))
  const isFull = filled === INK_CELLS
  const head = isFull ? '' : tick % 2 === 0 ? '▸' : '▹'

  return [
    [
      { text: `${PENS[tick % PENS.length]} `, tone: 'bright' },
      { text: '▰'.repeat(filled), tone: 'bright' },
      { text: head, tone: 'mid' },
      { text: '▱'.repeat(Math.max(0, INK_CELLS - filled - (head === '' ? 0 : 1))), tone: 'dim' },
      { text: `  ${shortCount(chars)} chars · ${seconds(tick)}`, tone: 'dim' },
    ],
  ]
}

/** Lengths a placeholder line takes, as fractions of the row: varied, fixed per line. */
const GHOST_WIDTHS = [0.92, 0.78, 0.97, 0.64, 0.86, 0.72]

/**
 * Faint placeholder lines, one per 80 characters written (at most six), the
 * last growing as the reply does, a brighter band sweeping down them.
 */
const ghost = (tick: number, chars: number, columns: number): Line[] => {
  const count = Math.min(GHOST_MAX_LINES, Math.max(1, Math.ceil(chars / GHOST_LINE_CHARS)))
  const lastShare = chars === 0 ? 0.15 : ((chars % GHOST_LINE_CHARS) || GHOST_LINE_CHARS) / GHOST_LINE_CHARS
  const room = Math.max(4, columns)
  const band = tick % (room + 12) - 6

  return Array.from({ length: count }, (_, row) => {
    const share = (GHOST_WIDTHS[row % GHOST_WIDTHS.length] ?? 1) * (row === count - 1 && count < GHOST_MAX_LINES ? lastShare : 1)
    const length = Math.max(2, Math.round(room * share))
    const centre = band - row * 2

    return Array.from({ length }, (_, column): Run => {
      const distance = Math.abs(column - centre)

      return distance <= 1
        ? { text: '▓', tone: 'mid' }
        : distance <= 3
          ? { text: '▒', tone: 'dim' }
          : { text: '░', tone: 'dim' }
    })
  })
}

/** The frame a design draws at a tick: one or more lines of runs. */
export const writingFrame = ({ design, tick, chars, columns }: FrameInput): Line[] => {
  if (design === 'shimmer') {
    return shimmer(tick)
  }

  if (design === 'quill') {
    return quill(tick, chars)
  }

  if (design === 'ghost') {
    return ghost(tick, chars, columns)
  }

  return dots(tick)
}

/** Joins neighbouring runs of one tone, so a frame draws in few Texts. */
export const mergeRuns = (line: Line): Line =>
  line.reduce<Run[]>((runs, run) => {
    const last = runs[runs.length - 1]

    if (last !== undefined && last.tone === run.tone) {
      return [...runs.slice(0, -1), { text: last.text + run.text, tone: run.tone }]
    }

    return run.text === '' ? runs : [...runs, run]
  }, [])

/** Columns a design's bubble body takes: room for its widest frame. */
export const writingColumns = (design: WritingDesign, chatColumns: number): number => {
  if (design === 'ghost') {
    return Math.max(20, Math.min(60, Math.floor(chatColumns * 0.5)))
  }

  if (design === 'quill') {
    return 2 + INK_CELLS + '  99.9k chars · 999s'.length
  }

  if (design === 'shimmer') {
    return SHIMMER_TEXT.length + 3
  }

  return '• • •   999s'.length
}

/** The design after this one, for a click or `/chisme writing next`. */
export const nextWriting = (design: WritingDesign): WritingDesign =>
  WRITING_DESIGNS[(WRITING_DESIGNS.indexOf(design) + 1) % WRITING_DESIGNS.length] ?? DEFAULT_WRITING
