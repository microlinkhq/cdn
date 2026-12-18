'use strict'

import got from 'got'
import { CDN_HOST, purgeHost, purgeTarget } from './purge.mjs'

const target = purgeTarget(process.env)

if (target.skip) {
  console.log(`Skipping the purge of ${CDN_HOST}: ${target.skip}`)
} else {
  const cloudflare = got.extend({
    prefixUrl: `https://api.cloudflare.com/client/v4/zones/${target.zoneId}/`,
    throwHttpErrors: false,
    responseType: 'json',
    resolveBodyOnly: true,
    headers: {
      Authorization: `Bearer ${target.token}`,
      'user-agent': undefined
    }
  })
  await purgeHost({ request: cloudflare })
  console.log(`✨ Purged every cached file of ${CDN_HOST}`)
}
