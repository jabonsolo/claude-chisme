import { expect, test } from 'claude-code/testing'

import { diffChip, diffStat, shortPath } from './diffstat'
import { EDIT_OUTPUT } from './test-kit'

test('diff stats count patch lines, a new file its lines', () => {
  expect(diffStat({}, EDIT_OUTPUT)).toEqual({
    path: EDIT_OUTPUT.filePath,
    added: 2,
    removed: 1,
  })
  expect(
    diffStat({ file_path: '/a.md' }, { type: 'create', content: 'x\ny\nz', structuredPatch: [] }),
  ).toEqual({ path: '/a.md', added: 3, removed: null })
  expect(diffStat({ notebook_path: '/n.ipynb' }, undefined)).toEqual({
    path: '/n.ipynb',
    added: 0,
    removed: 0,
  })
  expect(diffStat({}, undefined)).toBeNull()
  expect(diffChip({ path: 'a.md', added: 3, removed: null })).toBe('✎ a.md +3 new')
  expect(shortPath('/x/y/z.ts')).toBe('…/y/z.ts')
  expect(shortPath('y/z.ts')).toBe('y/z.ts')
})
