import got from 'got'

export const CDN_HOST = 'cdn.microlink.io'
const CLOUDFLARE_API = 'https://api.cloudflare.com/client/v4'
const REQUEST_TIMEOUT_MS = 10_000

const purgeTarget = ({ VERCEL_ENV, CLOUDFLARE_TOKEN, CLOUDFLARE_ZONE_ID }) => {
  if (VERCEL_ENV !== 'production') return { skip: `not a production deploy (${VERCEL_ENV ?? 'local'})` }
  const missing = Object.entries({ CLOUDFLARE_TOKEN, CLOUDFLARE_ZONE_ID })
    .filter(([, value]) => !value)
    .map(([name]) => name)
  if (missing.length > 0) throw new Error(`Cannot purge ${CDN_HOST}: ${missing.join(' and ')} not set`)
  return { token: CLOUDFLARE_TOKEN, zoneId: CLOUDFLARE_ZONE_ID }
}

const purgeHost = async ({ token, zoneId, apiUrl, timeoutMs }) => {
  const { statusCode, body } = await got.post(`${apiUrl}/zones/${zoneId}/purge_cache`, {
    json: { hosts: [CDN_HOST] },
    headers: { authorization: `Bearer ${token}`, 'user-agent': undefined },
    responseType: 'json',
    throwHttpErrors: false,
    retry: { methods: ['POST'] },
    timeout: { request: timeoutMs }
  })
  if (body?.success !== true) {
    throw new Error(`Cloudflare did not purge ${CDN_HOST}: HTTP ${statusCode} ${JSON.stringify(body?.errors ?? body)}`)
  }
}

export const purgeCdn = async ({ env, log = console.log, apiUrl = CLOUDFLARE_API, timeoutMs = REQUEST_TIMEOUT_MS }) => {
  const target = purgeTarget(env)
  if (target.skip) return log(`Skipping the purge of ${CDN_HOST}: ${target.skip}`)
  await purgeHost({ ...target, apiUrl, timeoutMs })
  log(`✨ Purged every cached file of ${CDN_HOST}`)
}
