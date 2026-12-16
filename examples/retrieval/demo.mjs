import { retrieve } from './route.mjs'

const access = { scope: 'reminders@r2', source: true, graph: true, notes: true }
const stale = { scope: 'reminders@r1' }
const callers = 'What calls schedule?'

const results = [
  retrieve('Where is schedule defined?', access),
  retrieve(callers, access),
  retrieve('Where is schedule defined and why was it changed?', access),
  retrieve(callers, { ...access, scan: true }, stale),
  retrieve(callers, access, stale)
]
console.log(JSON.stringify(results, null, 2))
