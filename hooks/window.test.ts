import { expect, test } from 'claude-code/testing'

import { callView, noticeParts, windowOf } from './window'

test('noticeParts ends the head at the quoted name', () => {
  expect(noticeParts('Agent "Fix finished tests" finished')).toEqual({ head: 'Agent "Fix finished tests"', tail: ' finished', isFailure: false })
  expect(noticeParts('Agent "x" failed: "boom"')).toEqual({ head: 'Agent "x"', tail: ' failed: "boom"', isFailure: true })
  expect(noticeParts('Monitor stopped')).toEqual({ head: 'Monitor', tail: ' stopped', isFailure: true })
  expect(noticeParts('Agent "Fix" failed: error "x" timed out')).toEqual({ head: 'Agent "Fix"', tail: ' failed: error "x" timed out', isFailure: true })
  expect(noticeParts('Background command "a" failed (exit code 1): "b" finished').isFailure).toBe(true)
})

test('a call window shows the command, then the output or why there is none', () => {
  expect(callView('Bash', { command: 'ls' }, { stdout: 'a\n', stderr: 'b' }, 'ok')).toEqual({
    command: 'ls',
    kind: 'plain',
    path: null,
    startLine: 1,
    lines: ['a', 'b'],
  })
  expect(callView('Bash', { command: 'ls' }, undefined, 'failed').lines).toEqual([
    '(failed, no output)',
  ])
  expect(
    callView(
      'Read',
      { file_path: '/a.ts' },
      { type: 'text', file: { filePath: '/a.ts', content: 'x\ny\n', startLine: 5 } },
      'ok',
    ),
  ).toEqual({ command: null, kind: 'source', path: '/a.ts', startLine: 5, lines: ['x', 'y'] })
  expect(callView('Write', {}, { filePath: '/n.md', content: '# n', structuredPatch: [] }, 'ok').kind).toBe(
    'source',
  )
  expect(windowOf(['a', 'b', 'c'], 5, 2)).toEqual({ lines: ['b', 'c'], offset: 1, total: 3 })
  expect(windowOf(['a', 'b'], -3, 5)).toEqual({ lines: ['a', 'b'], offset: 0, total: 2 })
})

test('a notice splits what ran from how it ended', () => {
  expect(noticeParts('Background command "npm test" completed (exit code 0)')).toEqual({
    head: 'Background command "npm test"',
    tail: ' completed (exit code 0)',
    isFailure: false,
  })
  expect(noticeParts('Background command "x" completed (exit code 2)').isFailure).toBe(true)
  expect(noticeParts('Agent "y" failed').isFailure).toBe(true)
  expect(noticeParts('Something else')).toEqual({ head: 'Something else', tail: '', isFailure: false })
})
