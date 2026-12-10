import { expect, mock, test } from 'claude-code/testing'

import { engineDraws, SPINNER, runChat, drawsOn } from './test-kit'
import { FRAME_MS } from './writing-frames'

test('the spinner says Claude is typing, or working during tools', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    const props = e.props as { message: string | null }

    return <Text>{props.message ?? 'engine'}</Text>
  })

  const typing = await $.ui.mount(SPINNER)
  expect(await typing.find({ type: 'Text', text: /Claude is typing/ })).toBeTruthy()
  await typing.unmount()

  const working = await $.ui.mount({
    ...SPINNER,
    props: { ...SPINNER.props, mode: 'tool-use' },
  })
  expect(await working.find({ type: 'Text', text: /Claude is working/ })).toBeTruthy()
  await working.unmount()
})

test('the spinner speaks the theme\'s words', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    const props = e.props as { message: string | null }

    return <Text>{props.message ?? 'engine'}</Text>
  })
  on('command.register', () => ({ value: { command: 'chisme' } }))
  mock.store(on)
  await runChat($, 'theme ember')

  const ui = await $.ui.mount(SPINNER)
  expect(await ui.find({ type: 'Text', text: /Claude is stoking the fire/ })).toBeTruthy()
  await ui.unmount()
})

test('turn.step passes every chunk and the result on', async ($, on) => {
  drawsOn(on)
  const RESULT = {
    turnId: 't', index: 0, answer: 'Hello', toolUses: [], stopReason: 'end_turn', usage: null,
  } as const
  on('turn.step', async function* () {
    yield { kind: 'text', index: 0, text: 'Hel' } as const
    yield { kind: 'text', index: 0, text: 'lo' } as const
    yield { kind: 'stop', stopReason: 'end_turn', usage: null } as const

    return RESULT
  })

  const stream = $.turn.step({ turnId: 't', index: 0, model: 'opus', messageCount: 1 })
  const kinds: string[] = []

  // The stream's last step carries the result (`stream.result` stays unset here).
  let step = await stream.next()

  while (step.done !== true) {
    const chunk = step.value
    kinds.push(chunk.kind === 'text' ? chunk.text : chunk.kind)
    step = await stream.next()
  }

  expect(kinds).toEqual(['Hel', 'lo', 'stop'])
  expect(step.value).toEqual(RESULT)
})

test('while Claude writes, an animated typing bubble stands in for the spinner', async ($, on) => {
  engineDraws(on)
  drawsOn(on)
  const RESPONDING = { ...SPINNER, viewport: { columns: 100, rows: 40 }, props: { ...SPINNER.props, mode: 'responding' } } as const
  const ui = await $.ui.mount(RESPONDING)

  expect((await ui.find({ type: 'Client', key: 'writing' }))?.props.module).toBe('hooks/writing.tsx')
  expect(await ui.find({ type: 'Text', text: /Claude/ })).toBeTruthy()
  // dots: the first dot lifted, then the second one a frame later.
  expect(await ui.find({ in: 'writing', type: 'Text', text: /^●$/ })).toBeTruthy()
  await ui.advance(FRAME_MS)
  expect((await ui.findAll({ in: 'writing', type: 'Text' })).map(t => t.text).join('')).toMatch(/^• ● •/)

  // A click moves to the next design.
  await ui.pointer({ type: 'up', x: 0, y: 0, button: 'left', in: 'writing' })
  await ui.redraw()
  expect(await ui.find({ in: 'writing', type: 'Text', text: /is writing/ })).toBeTruthy()
  await ui.unmount()
})

test('with an app attached the spinner keeps its words, no typing bubble', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    const props = e.props as { message: string | null }

    return <Text>{props.message ?? 'engine'}</Text>
  })
  drawsOn(on, ['terminal', 'mobile'])

  const ui = await $.ui.mount({ ...SPINNER, viewport: { columns: 100, rows: 40 }, props: { ...SPINNER.props, mode: 'responding' } })
  expect(await ui.find({ type: 'Client' })).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: /Claude is typing/ })).toBeTruthy()
  await ui.unmount()
})
