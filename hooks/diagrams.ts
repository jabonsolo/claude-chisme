import { render } from '../vendor/lovely-mermaid/index'
import type { MermaidArt, Role } from '../vendor/lovely-mermaid/index'

import type { Look } from './themes'

export type { MermaidArt, Span } from '../vendor/lovely-mermaid/index'

/** The fence language a diagram is written in. */
export const DIAGRAM_LANGUAGE = 'mermaid'

/** Columns the diagram's block padding takes beside the art. */
export const DIAGRAM_PADDING = 2

/** The colour each part of a diagram draws in; undefined is the text's own. */
export type DiagramColours = Record<Role, string | undefined>

// Diagrams kept laid out: a row redraws often, and sizing and drawing it both ask.
const MAX_CACHED = 32
const laidOut = new Map<string, MermaidArt | null>()

/** The art for a source, laid out once and kept for the next ask; the oldest goes past MAX_CACHED. */
const renderOnce = (source: string): MermaidArt | null => {
  if (laidOut.has(source)) {
    return laidOut.get(source) ?? null
  }

  const art = render(source)
  laidOut.set(source, art)

  if (laidOut.size > MAX_CACHED) {
    const oldest = laidOut.keys().next().value

    if (oldest !== undefined) {
      laidOut.delete(oldest)
    }
  }

  return art
}

/**
 * A Mermaid source drawn as box-drawing art, or null when there is none to
 * show in `columns`: a diagram it cannot draw, or one wider than that. A null
 * draws the source as a code block instead.
 */
export const diagramArt = (source: string, columns: number): MermaidArt | null => {
  const art = renderOnce(source)

  return art !== null && art.width <= columns ? art : null
}

/** A diagram's colours from the theme: frames in Claude's colour, lines and their labels in the notices'. */
export const diagramColours = (look: Look): DiagramColours => ({
  border: look.claude.color,
  title: look.claude.color,
  edge: look.noticeColor,
  edgeLabel: look.noticeColor,
  text: undefined,
  none: undefined,
})
