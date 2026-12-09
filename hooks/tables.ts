export type Align = 'left' | 'center' | 'right'

export type TableData = { header: string[]; align: Align[]; rows: string[][] }

/** One drawn line of a table; the header's lines are bold. */
export type TableLine = { text: string; isHeader: boolean }

// The delimiter row under a table's header: `|---|:---:|--:|`.
const DELIMITER_CELL = /^\s*:?-{1,}:?\s*$/
// The fewest columns a cell wraps to before the table is drawn as a list.
const MIN_CELL = 4
// Each column's two spaces of padding and its left border, plus the last border.
const CHROME_PER_COLUMN = 3

const splitRow = (line: string): string[] => {
  const trimmed = line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '')

  return trimmed.split(/(?<!\\)\|/).map(cell => cell.trim().replace(/\\\|/g, '|'))
}

/** Markdown a cell may hold, drawn as plain text: emphasis marks, code ticks, link targets. */
export const plainCell = (cell: string): string =>
  cell
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(?<![\w*])\*(?!\s)(.+?)\*(?!\w)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/<br\s*\/?>/gi, ' ')

const isDelimiter = (line: string, columns: number): boolean => {
  if (!line.includes('-')) {
    return false
  }

  const cells = splitRow(line)

  return cells.length === columns && cells.every(cell => DELIMITER_CELL.test(cell))
}

const alignOf = (cell: string): Align => {
  const trimmed = cell.trim()

  if (trimmed.startsWith(':') && trimmed.endsWith(':')) {
    return 'center'
  }

  return trimmed.endsWith(':') ? 'right' : 'left'
}

/**
 * A GFM table starting at `lines[start]`: its data and the index past its
 * last row, or null where no table starts there.
 */
export const readTable = (lines: string[], start: number): { table: TableData; end: number } | null => {
  const head = lines[start] ?? ''

  if (!head.includes('|')) {
    return null
  }

  const header = splitRow(head)
  const delimiter = lines[start + 1] ?? ''

  if (header.length < 2 || !isDelimiter(delimiter, header.length)) {
    return null
  }

  const align = splitRow(delimiter).map(alignOf)
  const rows: string[][] = []
  let end = start + 2

  while (end < lines.length && (lines[end] ?? '').includes('|') && (lines[end] ?? '').trim() !== '') {
    const cells = splitRow(lines[end] ?? '')
    rows.push(header.map((_, column) => plainCell(cells[column] ?? '')))
    end += 1
  }

  return { table: { header: header.map(plainCell), align, rows }, end }
}

const widthOf = (text: string): number => Array.from(text).length

/** Words of `text` wrapped to `width` columns; a longer word is cut across lines. */
export const wrapCell = (text: string, width: number): string[] => {
  const lines: string[] = []
  let line = ''

  for (const word of text.split(/\s+/).filter(Boolean)) {
    let rest = word

    while (widthOf(rest) > width) {
      if (line !== '') {
        lines.push(line)
        line = ''
      }

      const chars = Array.from(rest)
      lines.push(chars.slice(0, width).join(''))
      rest = chars.slice(width).join('')
    }

    if (line === '') {
      line = rest
    } else if (widthOf(line) + 1 + widthOf(rest) <= width) {
      line = `${line} ${rest}`
    } else {
      lines.push(line)
      line = rest
    }
  }

  return line === '' && lines.length > 0 ? lines : [...lines, line]
}

const pad = (text: string, width: number, align: Align): string => {
  const room = Math.max(0, width - widthOf(text))

  if (align === 'right') {
    return `${' '.repeat(room)}${text}`
  }

  if (align === 'center') {
    const left = Math.floor(room / 2)

    return `${' '.repeat(left)}${text}${' '.repeat(room - left)}`
  }

  return `${text}${' '.repeat(room)}`
}

/** The columns a table's text needs, unwrapped. */
export const naturalWidths = ({ header, rows }: TableData): number[] =>
  header.map((cell, column) =>
    Math.max(1, widthOf(cell), ...rows.map(row => widthOf(row[column] ?? ''))),
  )

/** Narrows the widest column a column at a time until they fit `room`; null where they cannot. */
const fitWidths = (natural: number[], room: number): number[] | null => {
  const widths = [...natural]
  let total = widths.reduce((sum, width) => sum + width, 0)

  while (total > room) {
    const widest = widths.indexOf(Math.max(...widths))

    if ((widths[widest] ?? 0) <= MIN_CELL) {
      return null
    }

    widths[widest] = (widths[widest] ?? 0) - 1
    total -= 1
  }

  return widths
}

const rule = (widths: number[], [left, middle, right]: [string, string, string]): string =>
  `${left}${widths.map(width => '─'.repeat(width + 2)).join(middle)}${right}`

const rowLines = (cells: string[], widths: number[], align: Align[], isHeader: boolean): TableLine[] => {
  const wrapped = cells.map((cell, column) => wrapCell(cell, widths[column] ?? MIN_CELL))
  const height = Math.max(...wrapped.map(lines => lines.length))

  return Array.from({ length: height }, (_, line) => ({
    text: `│ ${wrapped
      .map((lines, column) =>
        pad(lines[line] ?? '', widths[column] ?? MIN_CELL, isHeader ? 'center' : (align[column] ?? 'left')),
      )
      .join(' │ ')} │`,
    isHeader,
  }))
}

/** The table as a list, where its columns cannot fit: each row's first cell, then `Header: value`. */
const listLines = ({ header, rows }: TableData, width: number): TableLine[] =>
  rows.flatMap((row, index) => [
    ...(index === 0 ? [] : [{ text: '', isHeader: false }]),
    ...wrapCell(row[0] ?? '', width).map(text => ({ text, isHeader: true })),
    ...header.slice(1).flatMap((name, column) =>
      wrapCell(`${name}: ${row[column + 1] ?? ''}`, Math.max(1, width - 2)).map((text, line) => ({
        text: `${line === 0 ? '• ' : '  '}${text}`,
        isHeader: false,
      })),
    ),
  ])

/**
 * The table drawn in at most `width` columns: boxed, its cells wrapped to fit;
 * as a list of rows where even narrowed columns cannot fit.
 */
export const layoutTable = (table: TableData, width: number): TableLine[] => {
  const room = width - CHROME_PER_COLUMN * table.header.length - 1
  const widths = fitWidths(naturalWidths(table), room)

  if (widths === null) {
    return listLines(table, width)
  }

  return [
    { text: rule(widths, ['┌', '┬', '┐']), isHeader: false },
    ...rowLines(table.header, widths, table.align, true),
    { text: rule(widths, ['├', '┼', '┤']), isHeader: false },
    ...table.rows.flatMap((row, index) => [
      ...(index === 0 ? [] : [{ text: rule(widths, ['├', '┼', '┤']), isHeader: false }]),
      ...rowLines(row, widths, table.align, false),
    ]),
    { text: rule(widths, ['└', '┴', '┘']), isHeader: false },
  ]
}

/** The widest line the table draws with nothing wrapped, for sizing its bubble. */
export const tableMeasure = (table: TableData): string =>
  '─'.repeat(naturalWidths(table).reduce((sum, width) => sum + width + CHROME_PER_COLUMN, 1))
