import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import { baseOfTheme } from './themes'
import type { Base } from './themes'
import type { On } from './state'

// Shared state: the same plugin and key name the same value in every file.
const detectedBase = atom({ plugin: 'chisme', key: 'detectedBase' } as const, 'dark' as Base)

/** The `/config` row Claude Code's own theme lives in. */
const THEME_ROW = 'theme'

/**
 * Reads Claude Code's theme from `/config` and keeps its base. A theme whose
 * name starts with "light" is a light base, anything else (or none) dark; a
 * failed read draws for dark and says so.
 */
export async function detectBase($: EngineInterface): Promise<void> {
  try {
    const rows = await $.config.list()
    const row = rows.find(each => each.key === THEME_ROW)
    const base = baseOfTheme(row?.value)

    // An unchanged base writes nothing: a write redraws every row.
    if ((await read($, detectedBase)) !== base) {
      await update($, detectedBase, () => base)
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    $.ui.toast(`chisme: could not read Claude Code's theme (${reason}); drawing for a dark terminal.`)
    await update($, detectedBase, () => 'dark' as Base)
  }
}

/** Follows a change of Claude Code's theme as it is written; the event always passes on. */
export function registerBase(on: On) {
  on('config.set', { key: THEME_ROW }, async ($, e, next) => {
    const result = await next(e)

    if (result.value !== undefined) {
      await update($, detectedBase, () => baseOfTheme(result.value))
    }

    return result
  }).catch((_, e, next) => next(e))
}
