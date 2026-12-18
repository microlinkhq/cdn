import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CDN_HOST, purgeHost, purgeTarget } from '../scripts/purge.mjs'

const PRODUCTION = { VERCEL_ENV: 'production', CLOUDFLARE_TOKEN: 'token', CLOUDFLARE_ZONE_ID: 'zone' }

const replying = reply => {
  const calls = []
  const request = async (path, options) => {
    calls.push({ path, options })
    return reply
  }
  return { calls, request }
}

test('purges the whole cdn host, so every Origin variant goes', async () => {
  const { calls, request } = replying({ success: true, errors: [] })
  await purgeHost({ request })
  assert.deepEqual(calls, [{ path: 'purge_cache', options: { method: 'POST', json: { hosts: [CDN_HOST] } } }])
})

test('fails when Cloudflare rejects the purge', async () => {
  const { request } = replying({ success: false, errors: [{ code: 10000, message: 'Authentication error' }] })
  await assert.rejects(purgeHost({ request }), /did not purge cdn\.microlink\.io: .*Authentication error/)
})

test('fails when Cloudflare answers without a success flag', async () => {
  const { request } = replying(undefined)
  await assert.rejects(purgeHost({ request }), /did not purge/)
})

test('a production deploy purges with its credentials', () => {
  assert.deepEqual(purgeTarget(PRODUCTION), { token: 'token', zoneId: 'zone' })
})

test('a production deploy without credentials fails and names them', () => {
  assert.throws(() => purgeTarget({ VERCEL_ENV: 'production', CLOUDFLARE_TOKEN: 'token' }), /CLOUDFLARE_ZONE_ID not set/)
  assert.throws(() => purgeTarget({ VERCEL_ENV: 'production' }), /CLOUDFLARE_TOKEN and CLOUDFLARE_ZONE_ID not set/)
})

test('preview and local builds skip the purge', () => {
  assert.match(purgeTarget({ ...PRODUCTION, VERCEL_ENV: 'preview' }).skip, /preview/)
  assert.match(purgeTarget({}).skip, /local/)
})
