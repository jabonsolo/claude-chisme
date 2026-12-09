/**
 * Holds a reply's text pieces back until their run is over, so the transcript
 * never draws raw text mid-stream: the bubble draws the block whole.
 *
 * What follows a text piece (its block's end, the next block's start) waits
 * with it, in order, until a chunk of another kind (a tool call, thinking, the
 * stop) or the stream's end lets them all through. Other chunks pass at once.
 * Returns what the stream returned.
 */
export async function* holdText<C extends { kind: string }, R>(
  stream: AsyncIterator<C, R>,
): AsyncGenerator<C, R> {
  const held: C[] = []

  for (;;) {
    const step = await stream.next()

    if (step.done === true) {
      yield* held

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
