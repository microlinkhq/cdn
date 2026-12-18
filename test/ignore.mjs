import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import test from 'node:test'

test('the pre-commit formatter leaves the served files alone', async () => {
  const ignore = await readFile(new URL('../.prettierignore', import.meta.url), 'utf8')
  assert.ok(ignore.split('\n').includes('dist'))
})
