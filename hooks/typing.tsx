import { atom, read, update } from 'claude-code'

import { bubble } from './bubbles'
import { holdText, holdsText } from './hold'
import { ASSISTANT_SHARE, bubbleWidth, chatColumns } from './layout'
import { lookOf, WRITING_KEY } from './state'
import type { Context, On } from './state'
import { DEFAULT_WRITING, isWritingDesign, nextWriting, writingColumns } from './writing-frames'

// Shared state: the same plugin and key name the same value in every file.
const isOff = atom({ plugin: 'chat-bubbles', key: 'isOff' } as const, false)
const writing = atom({ plugin: 'chat-bubbles', key: 'writing' } as const, DEFAULT_WRITING as string)
const written = atom({ plugin: 'chat-bubbles', key: 'written' } as const, 0)

// What the plain design's spinner says while a reply is written; the spinner adds `…`.
export const WRITING = 'writing'
// The typing bubble's animation: its key in the drawing, and its count step.
const WRITING_CLIENT = 'writing'
const COUNT_STEP = 40

/** Counts a reply's text as it streams, writing the count every COUNT_STEP characters. */
async function* counted<C extends { kind: string; text?: string }, R>(
  stream: AsyncIterator<C, R>,
  onCount: (chars: number) => Promise<void>,
): AsyncGenerator<C, R> {
  let chars = 0
  let told = 0

  for (;;) {
    const step = await stream.next()

    if (step.done === true) {
      return step.value
    }

    if (step.value.kind === 'text') {
      chars += step.value.text?.length ?? 0

      if (chars - told >= COUNT_STEP) {
        told = chars
        await onCount(chars)
      }
    }

    yield step.value
  }
}

/**
 * While Claude writes: the reply's text held back until its block is whole,
 * and a typing bubble in the spinner's place; the spinner's words otherwise.
 */
export function registerTyping(on: On, { settings }: Context) {
  // A click on the typing bubble moves to the next design.
  on('ui.message', async ($, e, next) => {
    if (e.element !== WRITING_CLIENT) {
      return next(e)
    }

    const current = await read($, writing)
    const chosen = nextWriting(isWritingDesign(current) ? current : DEFAULT_WRITING)
    await update($, writing, () => chosen)
    await $.store.set(WRITING_KEY, chosen)

    return next(e)
  })

  // The main reply's text reaches the transcript a whole block at a time, so
  // it draws straight into its bubble instead of streaming raw first. Only
  // where every surface is a terminal: the apps draw no typing bubble, and
  // would stop streaming for nothing.
  on('turn.step', async function* ($, e, next) {
    const stream = next(e)
    const isHeld =
      e.agentId === undefined && !(await read($, isOff)) && holdsText(await $.session.surfaces())

    if (!isHeld) {
      return yield* stream
    }

    await update($, written, () => 0)

    return yield* holdText(counted(stream, async chars => {
      await update($, written, () => chars)
    }))
  })

  on(
    'ui.render',
    { component: 'Spinner', surface: 'terminal' },
    async ($, e, next) => {
      if (e.props.message !== null || (await read($, isOff))) {
        return next(e)
      }

      const look = await lookOf($, settings)

      // The reply's text is held back (turn.step): a typing bubble stands in.
      if (e.props.mode === 'responding' && holdsText(await $.session.surfaces())) {
        const stored = await read($, writing)
        const design = isWritingDesign(stored) ? stored : DEFAULT_WRITING

        if (design === 'plain') {
          return next({ ...e, props: { ...e.props, message: WRITING } })
        }

        const table = $.ui.resolve(e)
        const chatWidth = chatColumns(e.viewport?.columns, look.maxWidth)
        const columns = writingColumns(design, chatWidth)

        return bubble(table, {
          look,
          speaker: look.claude,
          label: look.labels.claude,
          width: bubbleWidth('x'.repeat(columns), look.labels.claude, chatWidth, ASSISTANT_SHARE),
          side: 'left',
          chatWidth,
          body: (
            <table.Client
              key={WRITING_CLIENT}
              module="./writing.tsx"
              props={{ design, color: look.claude.color, chars: await read($, written), columns }}
            />
          ),
        })
      }

      const isWorking = e.props.mode === 'tool-use' || e.props.mode === 'tool-input'
      const message = isWorking ? look.spinner.working : look.spinner.typing

      return next({ ...e, props: { ...e.props, message } })
    },
  ).catch((_, e, next) => next(e))
}
