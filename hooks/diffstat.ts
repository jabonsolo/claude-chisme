export type DiffStat = { path: string; added: number; removed: number | null }

type Hunk = { lines?: unknown }

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}

const PATH_FIELDS = ['file_path', 'notebook_path', 'filePath'] as const

const pathOf = (input: unknown, output: unknown): string => {
  for (const source of [asRecord(output), asRecord(input)]) {
    const field = PATH_FIELDS.find(name => typeof source[name] === 'string')

    if (field !== undefined) {
      return String(source[field])
    }
  }

  return ''
}

const countPatch = (patch: unknown): { added: number; removed: number } | null => {
  if (!Array.isArray(patch)) {
    return null
  }

  let added = 0
  let removed = 0

  for (const hunk of patch as Hunk[]) {
    const lines = Array.isArray(hunk?.lines) ? hunk.lines : []

    for (const line of lines) {
      if (typeof line !== 'string') {
        continue
      }

      if (line.startsWith('+')) {
        added += 1
      } else if (line.startsWith('-')) {
        removed += 1
      }
    }
  }

  return { added, removed }
}

/**
 * Lines a file-changing call added and removed, from its result's patch. A new
 * file's patch is empty, so its added count is its line count and removed is
 * null. Null when the call names no file.
 */
export const diffStat = (input: unknown, output: unknown): DiffStat | null => {
  const path = pathOf(input, output)

  if (path === '') {
    return null
  }

  const result = asRecord(output)
  const counted = countPatch(result.structuredPatch)
  const isCreate = result.type === 'create'

  if (isCreate && typeof result.content === 'string') {
    return { path, added: result.content.split('\n').length, removed: null }
  }

  if (counted === null) {
    return { path, added: 0, removed: 0 }
  }

  return { path, ...counted }
}

/** The last `segments` parts of a path, so the chip names the file, not the tree. */
export const shortPath = (path: string, segments = 2): string => {
  const parts = path.split('/').filter(part => part !== '')

  return parts.length <= segments ? path : `…/${parts.slice(-segments).join('/')}`
}

/** `✎ hooks/register.tsx +12 −4`, or `+40 new` for a new file. */
export const diffChip = (stat: DiffStat): string => {
  const counts =
    stat.removed === null ? `+${stat.added} new` : `+${stat.added} −${stat.removed}`

  return `✎ ${shortPath(stat.path)} ${counts}`
}
