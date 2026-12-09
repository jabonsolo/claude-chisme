/**
 * Holds a reply's text pieces back until their run is over, so the transcript
 * never draws raw text mid-stream: the bubble draws the block whole.
 *
 * What follows a text piece (its block's end, the next block's start) waits
 * with it, in order, until a chunk of another kind (a tool call, thinking, the
 * stop) or the stream's end lets them all through. Other chunks pass at once.
 * A stream cut off by an error (an interrupt, a failed request) lets what it
 * held through first, so the transcript keeps the partial text, then rethrows.
 * Returns what the stream returned.
 */
export async function* holdText<C extends { kind: string }, R>(
  stream: AsyncIterator<C, R>,
): AsyncGenerator<C, R> {
  const held: C[] = []

  for (;;) {
    let step: IteratorResult<C, R>

    try {
      step = await stream.next()
    } catch (error) {
      yield* held.splice(0)
      throw error
    }

    if (step.done === true) {
      yield* held.splice(0)

      return step.value
    }

    const chunk = step.value

    if (chunk.kind === 'text' || (held.length > 0 && chunk.kind === 'engine')) {
      held.push(chunk)
      continue
    }

    yield* held.splice(0)
    yield chunk
  }
}

/** Whether a reply's text may be held: every surface drawing the session is a terminal. */
export const holdsText = (surfaces: readonly string[]): boolean =>
  surfaces.length > 0 && surfaces.every(surface => surface === 'terminal')
