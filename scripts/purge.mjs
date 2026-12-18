export const CDN_HOST = 'cdn.microlink.io'

export const purgeTarget = ({ VERCEL_ENV, CLOUDFLARE_TOKEN, CLOUDFLARE_ZONE_ID }) => {
  if (VERCEL_ENV !== 'production') return { skip: `not a production deploy (${VERCEL_ENV ?? 'local'})` }
  const missing = Object.entries({ CLOUDFLARE_TOKEN, CLOUDFLARE_ZONE_ID })
    .filter(([, value]) => !value)
    .map(([name]) => name)
  if (missing.length > 0) throw new Error(`Cannot purge ${CDN_HOST}: ${missing.join(' and ')} not set`)
  return { token: CLOUDFLARE_TOKEN, zoneId: CLOUDFLARE_ZONE_ID }
}

export const purgeHost = async ({ request, host = CDN_HOST }) => {
  const reply = await request('purge_cache', { method: 'POST', json: { hosts: [host] } })
  if (reply?.success !== true) {
    throw new Error(`Cloudflare did not purge ${host}: ${JSON.stringify(reply?.errors ?? reply)}`)
  }
  return reply
}
