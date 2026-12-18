'use strict'

import { purgeCdn } from './purge.mjs'

await purgeCdn({ env: process.env })
