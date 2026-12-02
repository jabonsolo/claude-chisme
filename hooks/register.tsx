import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import { ASSISTANT_SHARE, USER_SHARE, bubbleWidth } from './layout'
import { measureText, splitSegments } from './segments'
import { toolSummary } from './summary'

// Background behind code blocks in Claude's bubbles: lighter than Ghostty's #282c34.
const CODE_BACKGROUND = '#3a3f4b'
const USER_LABEL = 'You'
const ASSISTANT_LABEL = 'Claude'
const DEFAULT_COLUMNS = 80
// Results that carry what a person reviews (diffs) stay visible.
const KEPT_RESULTS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])

const isOff = atom({ plugin: 'chat-bubbles', key: 'isOff' } as const, false)

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'chat',
      description: 'Turn the chat bubble view on or off',
    })

    return next(e)
  })

  on('command.run', { command: 'chat' }, async $ => {
    const wasOff = await read($, isOff)
    await update($, isOff, () => !wasOff)

    return { text: wasOff ? 'Chat view on.' : 'Chat view off.' }
  })

  on(
    'ui.render',
    { component: 'UserMessage', surface: 'terminal' },
    async ($, e, next) => {
      const isOwnPrompt = e.props.origin.kind === 'composer'

      if (!isOwnPrompt || e.props.isExpanded || (await read($, isOff))) {
        return next(e)
      }

      const { Box, Text } = $.ui.resolve(e)
      const columns = e.viewport?.columns
      const width = bubbleWidth(e.props.text, USER_LABEL, columns, USER_SHARE)

      return (
        <Box flexDirection="row" justifyContent="flex-end" marginTop={1}>
          <Box
            flexDirection="column"
            width={width}
            borderStyle="round"
            borderColor="suggestion"
            paddingX={1}
          >
            <Text color="suggestion" weight="bold">
              {USER_LABEL}
            </Text>
            <Text>{e.props.text}</Text>
          </Box>
        </Box>
      )
    },
  ).catch((_, e, next) => next(e))

  on(
    'ui.render',
    { component: 'AssistantMessage', surface: 'terminal' },
    async ($, e, next) => {
      if (e.props.isSummary || (await read($, isOff))) {
        return next(e)
      }

      const { Box, Code, Markdown, Text } = $.ui.resolve(e)
      const columns = e.viewport?.columns
      const segments = splitSegments(e.props.text)
      const width = bubbleWidth(
        measureText(segments),
        ASSISTANT_LABEL,
        columns,
        ASSISTANT_SHARE,
      )

      return (
        <Box
          flexDirection="column"
          width={width}
          borderStyle="round"
          borderColor="claude"
          paddingX={1}
          marginTop={e.props.isFirstOfReply ? 1 : 0}
        >
          {e.props.isFirstOfReply ? (
            <Text color="claude" weight="bold">
              {ASSISTANT_LABEL}
            </Text>
          ) : null}
          {segments.map(segment =>
            segment.kind === 'markdown' ? (
              <Markdown text={segment.text} />
            ) : (
              <Box
                flexDirection="column"
                backgroundColor={CODE_BACKGROUND}
                paddingX={1}
                marginY={1}
              >
                <Code
                  source={segment.source}
                  language={segment.language === '' ? undefined : segment.language}
                  startLine={1}
                />
              </Box>
            ),
          )}
        </Box>
      )
    },
  ).catch((_, e, next) => next(e))

  on(
    'ui.render',
    { component: 'Spinner', surface: 'terminal' },
    async ($, e, next) => {
      if (e.props.message !== null || (await read($, isOff))) {
        return next(e)
      }

      const isWorking = e.props.mode === 'tool-use' || e.props.mode === 'tool-input'
      const message = isWorking ? 'Claude is working' : 'Claude is typing'

      return next({ ...e, props: { ...e.props, message } })
    },
  ).catch((_, e, next) => next(e))

  on(
    'ui.render',
    { component: 'ToolUse', surface: 'terminal' },
    async ($, e, next) => {
      const { isExpanded, isRunning, isErrored, isInterrupted } = e.props
      const isPlain = !isExpanded && !isRunning && !isErrored && !isInterrupted

      if (!isPlain || (await read($, isOff))) {
        return next(e)
      }

      const { Text } = $.ui.resolve(e)
      const columns = e.viewport?.columns ?? DEFAULT_COLUMNS
      const room = columns - e.props.tool.length - 8
      const summary = toolSummary(e.props.input, room)

      return (
        <Text dimColor wrap="truncate-end">
          {'  ⚙ '}
          {e.props.tool}
          {summary === '' ? '' : ` · ${summary}`}
        </Text>
      )
    },
  ).catch((_, e, next) => next(e))

  on(
    'ui.render',
    { component: 'ToolResult', surface: 'terminal' },
    async ($, e, next) => {
      const isHideable =
        !e.props.isExpanded && !e.props.isErrored && !KEPT_RESULTS.has(e.props.tool)

      if (!isHideable || (await read($, isOff))) {
        return next(e)
      }

      const { Box } = $.ui.resolve(e)

      return <Box />
    },
  ).catch((_, e, next) => next(e))
}
