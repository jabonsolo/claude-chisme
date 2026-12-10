import { expect, test } from 'claude-code/testing'

import { BIGOTES, SOMBREROS, charroArt } from './charro'
import type { ArtRun } from './charro'
import { contrast } from './test-kit'

const glyphs = (art: ArtRun[][]) => art.map(row => row.map(run => run.text).join(''))

test('charro: the default is a bordado sombrero over a zapata bigote', () => {
  expect(glyphs(charroArt('bordado', 'zapata'))).toEqual([
    '    ▗███▖    ',
    '▙   ▄▄▄▄▄   ▟',
    '▙█▟▙█▟▙█▟▙█▟█',
    '   ▐▛███▜▌   ',
    '  ▝▜█▄▄▄█▛▘  ',
    '    ▘▘ ▝▝    ',
  ])
})

test('charro: clásico and fino', () => {
  expect(glyphs(charroArt('clásico', 'fino'))).toEqual([
    '    ▄███▄    ',
    '█▄▄▄▄▄▄▄▄▄▄▄█',
    '   ▐▛███▜▌   ',
    '  ▝▜▙▄▄▄▟▛▘  ',
    '    ▘▘ ▝▝    ',
  ])
})

test('charro: no sombrero and no bigote is Claude as Claude Code draws it', () => {
  expect(glyphs(charroArt('ninguno', 'ninguno'))).toEqual([' ▐▛███▜▌ ', '▝▜█████▛▘', '  ▘▘ ▝▝  '])
  expect(charroArt('ninguno', 'ninguno').flat().filter(run => run.text.trim() !== '').every(run => run.color === '#d77757' && [undefined, '#000000'].includes(run.backgroundColor))).toBe(true)
  const head = charroArt('ninguno', 'ninguno')[0]!
  expect(head.find(run => run.text === '▛')?.backgroundColor).toBe('#000000')
  expect(head.find(run => run.text === '▜')?.backgroundColor).toBe('#000000')
})

test('charro: every sombrero goes with every bigote', () => {
  for (const sombrero of SOMBREROS) {
    for (const bigote of BIGOTES) {
      expect(() => charroArt(sombrero, bigote)).not.toThrow()
    }
  }
})

test('charro: the hatband is green, white, red', () => {
  // The band is the bottom half of its cells, so it is the glyph colour and the straw above is the background.
  const band = charroArt('bordado', 'zapata')[1]!.filter(run => run.text.includes('▄') && run.backgroundColor === '#d6b478')
  expect(band.map(run => run.color)).toEqual(['#006847', '#f0f0f0', '#ce1126'])
})

// The shared `contrast` helper. White band and gold dots on straw are told apart by hue
// (ratios 1.7 and 1.1), so only the bigote, the one face feature, gets a ratio floor.
test('contrast: the bigote reads on Claude orange', () => {
  expect(contrast('#462819', '#d77757')).toBeGreaterThanOrEqual(3)
})

test('charro: blank halves carry no background', () => {
  const crown = charroArt('bordado', 'zapata')[0]!.find(run => run.text === '▗███▖')
  expect(crown).toEqual({ text: '▗███▖', color: '#d6b478' })
})
