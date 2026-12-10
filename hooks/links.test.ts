import { expect, test } from 'claude-code/testing'

import { drawsLinks, linkify, shortUrl, shownText } from './links'

test('bare URLs become links to themselves, cut to fit; code and links stay', () => {
  expect(linkify('See https://x.io/a/b.', 40)).toBe('See [https://x.io/a/b](https://x.io/a/b).')
  expect(linkify('[MR](https://x.io/1) and <https://y.io>', 40)).toBe(
    '[MR](https://x.io/1) and <https://y.io>',
  )
  expect(linkify('run `curl https://x.io/a`', 40)).toBe('run `curl https://x.io/a`')
  expect(linkify('(https://x.io/a_(b))', 40)).toBe('([https://x.io/a_(b)](https://x.io/a_(b)))')

  const mr = 'https://gitlab.com/acme/widgets/-/merge_requests/760'
  expect(linkify(mr, 30)).toBe(`[gitlab.com/…merge_requests/760](${mr})`)
  expect(shortUrl(mr, 30)).toHaveLength(30)
  expect(shortUrl('https://short.io/x', 30)).toBe('https://short.io/x')
  expect(shortUrl('https://a-very-long-host-name.example.com/x', 20)).toBe('a-very-long-host-na…')
})

test('the bubble is sized by the cut URL text', () => {
  const url = `https://gitlab.com/${'x'.repeat(100)}/760`

  expect(shownText(`See ${url}.`, 30)).toBe(`See gitlab.com/…${'x'.repeat(14)}/760.`)
})

test('links open from their text everywhere but a linkless terminal', () => {
  expect(drawsLinks('ghostty', undefined)).toBe(true)
  expect(drawsLinks(undefined, undefined)).toBe(true)
  expect(drawsLinks('herdr', undefined)).toBe(false)
  expect(drawsLinks('herdr', '1')).toBe(true)
  expect(drawsLinks('ghostty', '0')).toBe(false)
})
