import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import { logName } from './bubbles'
import { DEFAULTS } from './settings'
import { USER, ASSISTANT, engineDraws, runChat } from './test-kit'
import { STYLE_NAMES } from './themes'

test('a log names the speaker IRC style', () => {
  expect(logName('@', '<claude>')).toBe('@ <claude>')
  expect(logName('✻', 'Claude')).toBe('✻ Claude:')
})

const drawIn = async (
  $: Parameters<TestBody>[0],
  style: string,
  message: Parameters<Parameters<TestBody>[0]['ui']['mount']>[0],
) => {
  await runChat($, `style ${style}`)

  return $.ui.mount(message)
}

test('every style draws your prompt and Claude\'s reply with their names', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))
  mock.store(on)

  for (const style of STYLE_NAMES) {
    const user = await drawIn($, style, USER)
    expect(await user.find({ type: 'Text', text: /fix the CI job/ })).toBeTruthy()
    expect(await user.find({ type: 'Text', text: /You/ })).toBeTruthy()
    await user.unmount()

    const claude = await drawIn($, style, ASSISTANT)
    expect(await claude.find({ type: 'Markdown' })).toBeTruthy()
    expect(await claude.find({ type: 'Text', text: /Claude/ })).toBeTruthy()
    await claude.unmount()
  }
})

test('pill drops the border and caps the fill; bar draws a bar in your colour', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))
  mock.store(on)

  const pill = await drawIn($, 'pill', USER)
  const pillBoxes = await pill.findAll({ type: 'Box' })
  expect(pillBoxes.some(box => box.props.borderStyle !== undefined)).toBe(false)
  expect(pillBoxes.some(box => box.props.backgroundColor === DEFAULTS.user.fill)).toBe(true)
  expect(await pill.find({ type: 'Text', text: /^▄+$/ })).toBeTruthy()
  expect(await pill.find({ type: 'Text', text: /^◉ You$/ })).toBeTruthy()
  await pill.unmount()

  await runChat($, 'theme neon')
  const bar = await drawIn($, 'bar', USER)
  const barBoxes = await bar.findAll({ type: 'Box' })
  expect(barBoxes.some(box => box.props.backgroundColor === '#ff4fd8' && box.props.width === 1)).toBe(true)
  await bar.unmount()
})

test('shadow shades down and right; tail hangs a tail under the corner', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))
  mock.store(on)

  const shadow = await drawIn($, 'shadow', ASSISTANT)
  expect(await shadow.find({ type: 'Text', text: /^░+$/ })).toBeTruthy()
  await shadow.unmount()

  const left = await drawIn($, 'tail', ASSISTANT)
  expect(await left.find({ type: 'Text', text: '◤' })).toBeTruthy()
  await left.unmount()

  const right = await drawIn($, 'tail', USER)
  expect(await right.find({ type: 'Text', text: '◥' })).toBeTruthy()
  await right.unmount()
})

test('log puts the name before the text; a later part lines up under it', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))
  mock.store(on)
  await runChat($, 'theme irc')

  const first = await $.ui.mount(ASSISTANT)
  expect(await first.find({ type: 'Text', text: '@ <claude>' })).toBeTruthy()
  expect((await first.findAll({ type: 'Box' })).some(box => box.props.borderStyle !== undefined)).toBe(false)
  await first.unmount()

  const later = await $.ui.mount({ ...ASSISTANT, props: { ...ASSISTANT.props, isFirstOfReply: false } })
  expect(await later.find({ type: 'Text', text: /claude/ })).toBeFalsy()
  expect((await later.findAll({ type: 'Box' })).some(box => box.props.width === 11)).toBe(true)
  await later.unmount()
})
