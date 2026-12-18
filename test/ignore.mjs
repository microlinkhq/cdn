import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import test from 'node:test'

const readRoot = file => readFile(new URL(`../${file}`, import.meta.url), 'utf8')

test('the pre-commit hook leaves the served files alone', async () => {
  const prettierIgnore = (await readRoot('.prettierignore')).split(/\r?\n/)
  const { standard } = JSON.parse(await readRoot('package.json'))
  assert.ok(prettierIgnore.includes('dist'))
  assert.ok(standard.ignore.includes('dist'))
})
