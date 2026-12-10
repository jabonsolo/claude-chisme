import { expect, test } from 'claude-code/testing'

import { holdText, holdsText } from './hold'

test('reply text is held back until its block is over', async () => {
  const log: string[] = []
  const chunks = [
    { kind: 'engine', id: 'e1' },
    { kind: 'text', id: 't1' },
    { kind: 'text', id: 't2' },
    { kind: 'engine', id: 'e2' },
    { kind: 'tool', id: 'u1' },
    { kind: 'text', id: 't3' },
  ]
  async function* source() {
    for (const chunk of chunks) {
      log.push(`made ${chunk.id}`)
      yield chunk
    }
  }

  async function* withResult() {
    yield* source()

    return 'done'
  }
  const held = holdText(withResult())

  let step = await held.next()

  while (step.done !== true) {
    log.push(`shown ${step.value.id}`)
    step = await held.next()
  }

  expect(step.value).toBe('done')
  expect(log).toEqual([
    'made e1', 'shown e1',
    'made t1', 'made t2', 'made e2', 'made u1',
    'shown t1', 'shown t2', 'shown e2', 'shown u1',
    'made t3', 'shown t3',
  ])
})

test('a cut-off stream lets its held text through before the error', async () => {
  async function* source() {
    yield { kind: 'text', id: 't1' }
    yield { kind: 'text', id: 't2' }
    throw new Error('interrupted')
  }
  const shown: string[] = []
  const held = holdText(source())

  await expect((async () => {
    for (let step = await held.next(); step.done !== true; step = await held.next()) {
      shown.push(step.value.id)
    }
  })()).rejects.toThrow('interrupted')
  expect(shown).toEqual(['t1', 't2'])
})

test('reply text is held only where every surface is a terminal', () => {
  expect(holdsText(['terminal'])).toBe(true)
  expect(holdsText(['terminal', 'mobile'])).toBe(false)
  expect(holdsText(['desktop'])).toBe(false)
  expect(holdsText([])).toBe(false)
})
