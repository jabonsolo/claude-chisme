import type { ClientModule } from 'claude-code'

import { FRAME_MS, isWritingDesign, mergeRuns, writingFrame } from './writing-frames'

/** What the typing bubble's hook hands its animation. */
export type WritingProps = {
  design: string
  color: string
  chars: number
  columns: number
}

type WritingState = { tick: number }

/**
 * The typing bubble's body: a design's frames, a new one every FRAME_MS, the
 * first frame held still where less motion was asked for. A click asks the
 * hooks module for the next design.
 */
const Writing: ClientModule<WritingProps, WritingState> = (props, surface) => {
  const { Box, Text } = surface.elements

  if (surface.state === undefined) {
    surface.every(FRAME_MS, () => {
      if (!surface.isMotionReduced) {
        surface.setState({ tick: (surface.state?.tick ?? 0) + 1 })
      }
    })
    surface.onPointer(event => {
      if (event.type === 'up' && event.button === 'left') {
        surface.post({ next: true })
      }
    })
  }

  const design = isWritingDesign(props.design) ? props.design : 'dots'
  const lines = writingFrame({
    design,
    tick: surface.state?.tick ?? 0,
    chars: props.chars,
    columns: props.columns,
  })

  return (
    <Box flexDirection="column">
      {lines.map(line => (
        <Text wrap="truncate-end">
          {mergeRuns(line).map(run =>
            run.tone === 'dim' ? (
              <Text dimColor>{run.text}</Text>
            ) : (
              <Text color={props.color} dimColor={run.tone === 'mid'}>
                {run.text}
              </Text>
            ),
          )}
        </Text>
      ))}
    </Box>
  )
}

export default Writing
