import { expect, mock, test } from 'claude-code/testing'

import { USER, ASSISTANT, engineDraws, SPINNER, runChat, drawsOn, themeRow, startSession, claudeFill, baseSession } from './test-kit'

test('/chisme turns the bubbles off', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))

  const result = await $.command.run({
    command: 'chisme',
    args: 'off',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 100 },
  })
  expect(result.text).toBe('Chat view off.')

  const ui = await $.ui.mount(USER)
  expect(await ui.find({ type: 'Text', text: /engine/ })).toBeTruthy()
  await ui.unmount()
})

test('/chisme takes on, off and help', async ($, on) => {
  engineDraws(on)

  expect((await runChat($, '--help')).text).toMatch(/^Usage/)
  expect((await runChat($, 'off')).text).toBe('Chat view off.')
  expect((await runChat($, 'off')).text).toBe('Chat view off.')

  const ui = await $.ui.mount(USER)
  expect(await ui.find({ type: 'Text', text: /engine/ })).toBeTruthy()
  await ui.unmount()

  expect((await runChat($, 'ON')).text).toBe('Chat view on.')
})

test('/chisme theme redraws bubbles in the theme', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))

  mock.store(on)
  expect((await runChat($, 'theme phosphor')).text).toMatch(/^Theme: phosphor\..*; bar bubbles\.$/)
  // In a card, to see the theme's border and flat edge.
  await runChat($, 'style card')

  const user = await $.ui.mount(USER)
  expect(await user.find({ type: 'Text', text: /^> you@tty $/ })).toBeTruthy()
  const boxes = await user.findAll({ type: 'Box' })
  expect(boxes.some(box => box.props.borderStyle === 'single' && box.props.borderColor === '#7dff9a')).toBe(true)
  // A flat theme draws no raised edge.
  expect(boxes.filter(box => box.props.backgroundColor === '#04210f')).toHaveLength(1)
  await user.unmount()

  const claude = await $.ui.mount(ASSISTANT)
  expect(await claude.find({ type: 'Text', text: /^\$ claude@tty $/ })).toBeTruthy()
  await claude.unmount()
})

test('an unknown theme lists the themes and changes nothing', async ($, on) => {
  engineDraws(on)
  on('command.register', () => ({ value: { command: 'chisme' } }))

  expect((await runChat($, 'theme mauve')).text).toMatch(/^No theme "mauve"/)
  const ui = await $.ui.mount(USER)
  expect(await ui.find({ type: 'Text', text: /^◉ You $/ })).toBeTruthy()
  await ui.unmount()
})

test('/chisme writing picks a design; plain keeps the engine line', async ($, on) => {
  drawsOn(on)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    const props = e.props as { message: string | null }

    return <Text>{props.message ?? 'engine'}</Text>
  })
  on('command.register', () => ({ value: { command: 'chisme' } }))
  mock.store(on)

  expect((await runChat($, 'writing')).text).toContain('**dots** (current)')
  expect((await runChat($, 'writing quill')).text).toContain('Typing bubble: quill')
  expect((await runChat($, 'writing wobbly')).text).toContain('No typing bubble design')

  const RESPONDING = { ...SPINNER, viewport: { columns: 100, rows: 40 }, props: { ...SPINNER.props, mode: 'responding' } } as const
  const quill = await $.ui.mount(RESPONDING)
  expect(await quill.find({ in: 'writing', type: 'Text', text: /chars/ })).toBeTruthy()
  await quill.unmount()

  await runChat($, 'writing plain')
  const plain = await $.ui.mount(RESPONDING)
  expect(await plain.find({ type: 'Text', text: /^writing$/ })).toBeTruthy()
  expect(await plain.find({ type: 'Client' })).toBeFalsy()
  await plain.unmount()
})

test('/chisme base overrides auto and reports what auto resolved to', async ($, on) => {
  baseSession(on)
  on('config.list', () => ({ value: [themeRow('light')] }))
  await startSession($)

  expect((await runChat($, 'base')).text).toMatch(/\*\*auto\*\* \(current\): follows Claude Code's theme, light now/)
  expect((await runChat($, 'base dark')).text).toBe('Base: dark. Colours for a dark terminal.')
  expect(await claudeFill($)).toBe('#2a2a2a')
  expect((await runChat($, 'base auto')).text).toBe("Base: auto, light (Claude Code's theme).")
  expect(await claudeFill($)).toBe('#f2f2f2')
  expect((await runChat($, 'base light')).text).toBe('Base: light. Colours for a light terminal.')
  expect((await runChat($, 'base sepia')).text).toMatch(/^No base "sepia"\.\n\n/)
})

test('bare /chisme opens the settings pane, /chisme help prints the usage', async ($, on) => {
  const opened: unknown[] = []
  on('command.register', () => ({ value: { command: 'chisme' } }))
  on('ui.open', (_, e) => {
    opened.push(e)

    return { value: { isPlaced: true } }
  })

  const result = await runChat($, '')
  expect(result.text).toMatch(/settings opened/)
  expect(opened).toMatchObject([{ id: 'chisme', focus: true, closeOnEscape: true, backgroundColor: 'transparent' }])
  expect((await runChat($, 'help')).text).toMatch(/^Usage: \/chisme\. With no argument it opens the settings pane/)
  expect(opened).toHaveLength(1)
})
