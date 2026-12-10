/** A hat Claude can wear. */
export type Sombrero = 'bordado' | 'clásico' | 'alto' | 'ancho' | 'ninguno'

/** A moustache Claude can wear. */
export type Bigote = 'zapata' | 'fino' | 'caído' | 'manubrio' | 'brocha' | 'ninguno'

export const SOMBREROS: readonly Sombrero[] = ['bordado', 'clásico', 'alto', 'ancho', 'ninguno']
export const BIGOTES: readonly Bigote[] = ['zapata', 'fino', 'caído', 'manubrio', 'brocha', 'ninguno']

export const DEFAULT_SOMBRERO: Sombrero = 'bordado'
export const DEFAULT_BIGOTE: Bigote = 'zapata'

export const isSombrero = (value: unknown): value is Sombrero => SOMBREROS.some(name => name === value)
export const isBigote = (value: unknown): value is Bigote => BIGOTES.some(name => name === value)

/** What each sombrero and bigote looks like, for /chisme sombrero and /chisme bigote. */
export const OUTFIT_BLURBS: Record<Sombrero | Bigote, string> = {
  bordado: 'gold stitching on the brim',
  clásico: 'a low crown',
  alto: 'a tall crown',
  ancho: 'a dented crown',
  zapata: 'wide, down past the mouth',
  fino: 'a thin line',
  caído: 'drooping at the ends',
  manubrio: 'tips turned up',
  brocha: 'thick and square',
  ninguno: 'none',
}

/** A run of terminal cells drawn in the same hex colours. */
export type ArtRun = { text: string; color?: string; backgroundColor?: string }

type Point = readonly [x: number, y: number]
type Pixels = (string | undefined)[][]

const COLOURS = {
  claude: '#d77757',
  straw: '#d6b478',
  green: '#006847',
  white: '#f0f0f0',
  red: '#ce1126',
  bigote: '#462819',
  gold: '#d4a72c',
  eye: '#000000',
} as const

// Claude's two eyes: the blank quadrants of the head row's ▛ and ▜, painted black as Claude Code does.
const EYES: Point[] = [
  [5, 1],
  [12, 1],
]

const FRAME_WIDTH = 26
const CLAUDE_X = 4
// Claude as Claude Code draws it: 9 cells by 3 rows of quadrant glyphs.
const CLAUDE_ROWS = [' ▐▛███▜▌ ', '▝▜█████▛▘', '  ▘▘ ▝▝  ']
// Index of a glyph is its pixel mask: top-left 1, top-right 2, bottom-left 4, bottom-right 8.
const QUADRANTS = ' ▘▝▀▖▌▞▛▗▚▐▜▄▙▟█'
const QUADRANT_BITS: readonly (readonly [bit: number, dx: number, dy: number])[] = [
  [1, 0, 0],
  [2, 1, 0],
  [4, 0, 1],
  [8, 1, 1],
]

const span = (y: number, from: number, to: number): Point[] => Array.from({ length: to - from + 1 }, (_, i) => [from + i, y])

/** Pixels centred on Claude's head, `half` pixels to each side. */
const mid = (y: number, half: number): Point[] => span(y, 13 - half, 12 + half)

/** The four pixels at the ends of a brim `half` wide. */
const tips = (y: number, half: number): Point[] => [
  [13 - half, y],
  [14 - half, y],
  [11 + half, y],
  [12 + half, y],
]

const bandPixels = (y: number): [Point[], string][] => [
  [span(y, 8, 11), COLOURS.green],
  [span(y, 12, 13), COLOURS.white],
  [span(y, 14, 17), COLOURS.red],
]

type Hat = { rows: number; clawdY: number; paint: (grid: Pixels) => void }

const paint = (grid: Pixels, points: Point[], colour: string) => {
  for (const [x, y] of points) {
    grid[y]![x] = colour
  }
}

const paintBand = (grid: Pixels, y: number) => {
  for (const [points, colour] of bandPixels(y)) {
    paint(grid, points, colour)
  }
}

const HATS: Record<Sombrero, Hat> = {
  clásico: {
    rows: 4,
    clawdY: 4,
    paint: grid => {
      paint(grid, mid(0, 3), COLOURS.straw)
      paint(grid, mid(1, 5), COLOURS.straw)
      paint(grid, tips(2, 13), COLOURS.straw)
      paint(grid, mid(3, 13), COLOURS.straw)
      paintBand(grid, 2)
    },
  },
  alto: {
    rows: 6,
    clawdY: 6,
    paint: grid => {
      paint(grid, mid(1, 3), COLOURS.straw)
      paint(grid, mid(2, 4), COLOURS.straw)
      paint(grid, [...mid(3, 5), [0, 3], [25, 3]], COLOURS.straw)
      paint(grid, tips(4, 13), COLOURS.straw)
      paint(grid, mid(5, 13), COLOURS.straw)
      paintBand(grid, 4)
    },
  },
  bordado: {
    rows: 6,
    clawdY: 6,
    paint: grid => {
      paint(grid, mid(0, 3), COLOURS.straw)
      paint(grid, mid(1, 4), COLOURS.straw)
      paint(grid, [...mid(2, 5), [0, 2], [25, 2]], COLOURS.straw)
      paint(grid, tips(3, 13), COLOURS.straw)
      paint(grid, mid(4, 13), COLOURS.straw)
      paint(grid, mid(5, 13), COLOURS.straw)
      paint(grid, [1, 4, 7, 10, 13, 16, 19, 22].map((x): Point => [x, 4]), COLOURS.gold)
      paintBand(grid, 3)
    },
  },
  ancho: {
    rows: 5,
    clawdY: 4,
    paint: grid => {
      paint(grid, mid(0, 3), COLOURS.straw)
      paint(grid, mid(1, 4), COLOURS.straw)
      paint(grid, [...span(2, 5, 7), ...span(2, 18, 20)], COLOURS.straw)
      paint(grid, mid(3, 12), COLOURS.straw)
      paint(grid, tips(4, 13), COLOURS.straw)
      paintBand(grid, 2)
    },
  },
  ninguno: { rows: 0, clawdY: 0, paint: () => undefined },
}

// Moustache pixels in Claude's own 18 by 6 grid.
const BIGOTE_PIXELS: Record<Bigote, Point[]> = {
  fino: span(2, 5, 12),
  caído: [...span(2, 6, 11), [4, 3], [5, 3], [12, 3], [13, 3]],
  manubrio: [...span(3, 5, 12), [4, 2], [13, 2]],
  zapata: [...span(2, 4, 13), [4, 3], [5, 3], [12, 3], [13, 3]],
  brocha: [...span(2, 4, 13), ...span(3, 4, 13)],
  ninguno: [],
}

/** Claude's glyphs as an 18 by 6 pixel grid of the given colour. */
const decodeClaude = (): Pixels => {
  const grid: Pixels = Array.from({ length: CLAUDE_ROWS.length * 2 }, () => new Array<string | undefined>(CLAUDE_ROWS[0]!.length * 2))

  CLAUDE_ROWS.forEach((row, r) => {
    Array.from(row).forEach((glyph, c) => {
      const mask = QUADRANTS.indexOf(glyph)

      for (const [bit, dx, dy] of QUADRANT_BITS) {
        if (mask & bit) {
          grid[r * 2 + dy]![c * 2 + dx] = COLOURS.claude
        }
      }
    })
  })

  paint(grid, EYES, COLOURS.eye)

  return grid
}

const compose = (sombrero: Sombrero, bigote: Bigote): Pixels => {
  const hat = HATS[sombrero]
  const claude = decodeClaude()
  paint(claude, BIGOTE_PIXELS[bigote], COLOURS.bigote)

  const unevenHeight = Math.max(hat.rows, hat.clawdY + claude.length)
  const height = unevenHeight + (unevenHeight % 2)
  const grid: Pixels = Array.from({ length: height }, () => new Array<string | undefined>(FRAME_WIDTH))
  hat.paint(grid)

  claude.forEach((row, y) => {
    row.forEach((colour, x) => {
      if (colour !== undefined) {
        grid[y + hat.clawdY]![x + CLAUDE_X] = colour
      }
    })
  })

  return grid
}

type Cell = { text: string; color?: string; backgroundColor?: string }

/** One cell from its 2 by 2 pixels: the glyph takes the bottom-left colour, so the top edge is the background. */
const encodeCell = (quad: (string | undefined)[], row: number, col: number): Cell => {
  const colours = [...new Set(quad.filter((colour): colour is string => colour !== undefined))]

  if (colours.length === 0) {
    return { text: ' ' }
  }

  if (colours.length > 2 || (colours.length === 2 && quad.includes(undefined))) {
    throw new Error(`charro: cell ${row},${col} needs 3 colours`)
  }

  // An eye is always the background, so the orange stays the glyph.
  const bottom = quad[2] ?? quad[3] ?? colours[0]!
  const front = bottom === COLOURS.eye ? (colours.find(colour => colour !== COLOURS.eye) ?? bottom) : bottom
  const mask = QUADRANT_BITS.reduce((sum, [bit], i) => (quad[i] === front ? sum + bit : sum), 0)
  const back = colours.find(colour => colour !== front)

  return { text: QUADRANTS[mask]!, color: front, ...(back === undefined ? {} : { backgroundColor: back }) }
}

/** Joins neighbouring cells that share colours into runs. */
const mergeCells = (cells: Cell[]): ArtRun[] => {
  const runs: ArtRun[] = []

  for (const cell of cells) {
    const last = runs[runs.length - 1]

    if (last && last.color === cell.color && last.backgroundColor === cell.backgroundColor) {
      last.text += cell.text
      continue
    }

    runs.push({ ...cell })
  }

  return runs
}

/** Charro Claude as rows of coloured quadrant glyphs; blank columns are trimmed equally from both sides. */
export const charroArt = (sombrero: Sombrero, bigote: Bigote): ArtRun[][] => {
  const grid = compose(sombrero, bigote)

  const rows = Array.from({ length: grid.length / 2 }, (_, r) =>
    Array.from({ length: FRAME_WIDTH / 2 }, (_, c) =>
      encodeCell([grid[r * 2]![c * 2], grid[r * 2]![c * 2 + 1], grid[r * 2 + 1]![c * 2], grid[r * 2 + 1]![c * 2 + 1]], r, c)
    )
  )

  const columns = FRAME_WIDTH / 2
  const firstUsed = Math.min(...rows.map(row => row.findIndex(cell => cell.text !== ' ')).map(at => (at === -1 ? columns : at)))
  const lastUsed = Math.max(...rows.map(row => row.findLastIndex(cell => cell.text !== ' ')))
  const trim = Math.min(firstUsed, columns - 1 - lastUsed)

  return rows.map(row => mergeCells(row.slice(trim, columns - trim)))
}

/** Cells in the widest row. */
export const artWidth = (art: ArtRun[][]): number =>
  Math.max(0, ...art.map(row => row.reduce((width, run) => width + Array.from(run.text).length, 0)))
