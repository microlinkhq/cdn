import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { CDN_HOST, purgeCdn } from '../scripts/purge.mjs'

const PRODUCTION = { VERCEL_ENV: 'production', CLOUDFLARE_TOKEN: 'token', CLOUDFLARE_ZONE_ID: 'zone' }
const PURGED = { status: 200, body: '{"success":true,"errors":[]}' }
const HANG = {}

const cloudflare = async (t, ...replies) => {
  const calls = []
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    calls.push({ method: req.method, url: req.url, authorization: req.headers.authorization, agent: req.headers['user-agent'], body })
    const reply = replies[Math.min(calls.length, replies.length) - 1]
    if (reply !== HANG) res.writeHead(reply.status).end(reply.body)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  return { calls, apiUrl: `http://127.0.0.1:${server.address().port}` }
}

const purge = async ({ env = PRODUCTION, ...options }) => {
  const logs = []
  await purgeCdn({ env, log: line => logs.push(line), ...options })
  return logs
}

describe('purgeCdn', { concurrency: true }, () => {
  test('purges the whole cdn host, so every Origin variant goes', async t => {
    const { calls, apiUrl } = await cloudflare(t, PURGED)
    const logs = await purge({ apiUrl })
    assert.deepEqual(calls, [
      { method: 'POST', url: '/zones/zone/purge_cache', authorization: 'Bearer token', agent: undefined, body: `{"hosts":["${CDN_HOST}"]}` }
    ])
    assert.match(logs.join(), /Purged every cached file of cdn\.microlink\.io/)
  })

  test('fails with the status and errors when Cloudflare rejects the purge', async t => {
    const body = '{"success":false,"errors":[{"message":"Authentication error"}]}'
    const { apiUrl } = await cloudflare(t, { status: 403, body })
    await assert.rejects(purge({ apiUrl }), /did not purge cdn\.microlink\.io: HTTP 403 .*Authentication error/)
  })

  for (const [name, body, detail] of [['no success flag', '{}', '{}'], ['an empty body', '', '""'], ['a null body', 'null', 'null']]) {
    test(`fails when Cloudflare answers with ${name}`, async t => {
      const { apiUrl } = await cloudflare(t, { status: 200, body })
      await assert.rejects(purge({ apiUrl }), new RegExp(`did not purge cdn\\.microlink\\.io: HTTP 200 ${detail}$`))
    })
  }

  test('retries a purge that hangs', async t => {
    const { calls, apiUrl } = await cloudflare(t, HANG, PURGED)
    await purge({ apiUrl, timeoutMs: 200 })
    assert.equal(calls.length, 2)
  })

  test('a production deploy without credentials fails and names them', async () => {
    await assert.rejects(purge({ env: { VERCEL_ENV: 'production', CLOUDFLARE_TOKEN: 'token' } }), /: CLOUDFLARE_ZONE_ID not set/)
    await assert.rejects(purge({ env: { VERCEL_ENV: 'production' } }), /CLOUDFLARE_TOKEN and CLOUDFLARE_ZONE_ID not set/)
  })

  test('preview and local builds skip the purge', async t => {
    const { calls, apiUrl } = await cloudflare(t, PURGED)
    assert.match((await purge({ env: { ...PRODUCTION, VERCEL_ENV: 'preview' }, apiUrl })).join(), /preview/)
    assert.match((await purge({ env: {}, apiUrl })).join(), /local/)
    assert.equal(calls.length, 0)
  })

  test('postbuild hands its environment to the purge', async () => {
    const postbuild = fileURLToPath(new URL('../scripts/postbuild.mjs', import.meta.url))
    const { stdout } = await promisify(execFile)(process.execPath, [postbuild], { env: { VERCEL_ENV: 'preview' } })
    assert.match(stdout, /Skipping the purge of cdn\.microlink\.io: not a production deploy \(preview\)/)
  })
})

test('a missing file is never cached, so it is served as soon as it is deployed', async () => {
  const { routes } = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'))
  const errorRoutes = routes.slice(routes.findIndex(route => route.handle === 'error') + 1)
  assert.deepEqual(errorRoutes, [
    { status: 404, src: '/(.*)', headers: { 'Cache-Control': 'no-store, must-revalidate' } }
  ])
})
