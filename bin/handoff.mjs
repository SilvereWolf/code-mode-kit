import { open } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const kinds = new Set(['spec', 'adr', 'evidence'])
const checkStates = new Set(['passed', 'failed', 'unknown'])
const accessStates = new Set(['authorized', 'denied', 'revoked', 'missing', 'unavailable'])
const id = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,95}$/.test(value)
const scope = value => value && id(value.project) && id(value.revision)
const utc = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)) return NaN
  const ms = Date.parse(value)
  return Number.isFinite(ms) && new Date(ms).toISOString() === value.replace(/(?<!\.\d{3})Z$/, '.000Z') ? ms : NaN
}
const bounded = (n, maximum) => Number.isSafeInteger(n) && n > 0 && n <= maximum
const blocked = gaps => ({ status: 'blocked', coverage: 'incomplete', gaps, handoff: null })

// The caller supplies authoritative project scope, time, and observations.
// This is a formatter/validator, not a credential store or access broker.
export function prepareHandoff(ticket, observations, options) {
  const { scope: target, now, maxRefs = 8, maxBytes = 8192 } = options ?? {}
  const nowMs = utc(now)
  if (!scope(target) || !Number.isFinite(nowMs) || !bounded(maxRefs, 16) || !bounded(maxBytes, 16384)) {
    throw Error('Invalid host handoff options')
  }
  if (!ticket || !scope(ticket.scope) || !id(ticket.ticket) ||
      typeof ticket.nextStep !== 'string' || !ticket.nextStep.trim() ||
      Buffer.byteLength(ticket.nextStep) > 1024 || !Array.isArray(ticket.refs) ||
      !Array.isArray(ticket.checks) || ticket.checks.length > 32) throw Error('Invalid ticket handoff')
  if (ticket.scope.project !== target.project || ticket.scope.revision !== target.revision) {
    return blocked([{ reason: 'wrong-ticket-scope' }])
  }
  if (ticket.refs.length > maxRefs) return blocked([{ reason: 'reference-limit' }])
  if (!Array.isArray(observations) || observations.length > 64) throw Error('Invalid host authorization observations')
  const seen = new Map()
  for (const obs of observations) {
    if (!obs || !id(obs.id) || !scope(obs.scope) || !accessStates.has(obs.state)) {
      throw Error('Invalid host authorization observation')
    }
    if (seen.has(obs.id)) throw Error('Duplicate authorization observation')
    seen.set(obs.id, obs)
  }

  const refs = []
  const omitted = []
  const refIds = new Set()
  let specRequired = false
  let requiredMissing = false
  for (const ref of ticket.refs) {
    if (!ref || !id(ref.id) || !kinds.has(ref.kind) || typeof ref.required !== 'boolean' ||
        !id(ref.revision) || refIds.has(ref.id)) throw Error('Invalid reference')
    refIds.add(ref.id)
    if (ref.kind === 'spec' && ref.required) specRequired = true
    const obs = seen.get(ref.id)
    let reason
    if (!obs) reason = 'missing'
    else if (obs.scope.project !== target.project) reason = 'wrong-project'
    else if (obs.state !== 'authorized') reason = obs.state
    else if (obs.scope.revision !== ref.revision) reason = 'stale-revision'
    else {
      const checked = utc(obs.checkedAt)
      const expires = utc(obs.expiresAt)
      if (!Number.isFinite(checked) || !Number.isFinite(expires) ||
          checked > nowMs || nowMs - checked > 5 * 60 * 1000 || expires <= nowMs) reason = 'not-current'
    }
    if (reason) {
      omitted.push({ kind: ref.kind, reason })
      requiredMissing ||= ref.required
    } else {
      refs.push({ id: ref.id, kind: ref.kind, required: ref.required, revision: ref.revision })
    }
  }
  if (!specRequired) throw Error('Ticket requires a spec')
  if (requiredMissing) return blocked(omitted)

  const currentIds = new Set(refs.map(ref => ref.id))
  const checks = []
  const checkIds = new Set()
  for (const item of ticket.checks) {
    if (!item || !id(item.id) || checkIds.has(item.id) || !checkStates.has(item.state) ||
        (item.source !== undefined && !refIds.has(item.source))) throw Error('Invalid check evidence')
    checkIds.add(item.id)
    const source = currentIds.has(item.source) ? item.source : undefined
    // Do not turn evidence loss into green. Retain known failures as blockers.
    const state = item.state === 'passed' && !source ? 'unknown' : item.state
    checks.push({ id: item.id, state, ...(source ? { source } : {}) })
  }
  const report = {
    status: 'ready',
    coverage: omitted.length ? 'incomplete' : 'complete',
    gaps: omitted,
    handoff: {
      scope: { project: target.project, revision: target.revision },
      ticket: ticket.ticket, refs, checks, nextStep: ticket.nextStep
    }
  }
  return Buffer.byteLength(JSON.stringify(report)) <= maxBytes ? report : blocked([{ reason: 'byte-limit' }])
}

async function readJson(path, limit) {
  const file = await open(path, 'r')
  try {
    const stat = await file.stat()
    if (!stat.isFile() || stat.size > limit) throw Error('Input must be a bounded JSON file')
    const buffer = Buffer.alloc(limit + 1)
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0)
    if (bytesRead > limit) throw Error('Input exceeds limit')
    return JSON.parse(buffer.subarray(0, bytesRead).toString('utf8'))
  } finally { await file.close() }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    if (process.argv.length !== 4) throw Error('Usage: node bin/handoff.mjs ticket.json trusted-host.json')
    const ticket = await readJson(process.argv[2], 16384)
    const { observations, ...options } = await readJson(process.argv[3], 32768)
    const result = prepareHandoff(ticket, observations, options)
    console.log(JSON.stringify(result))
    if (result.status !== 'ready') process.exitCode = 1
  } catch (error) {
    // SyntaxError messages can echo source contents.
    console.error(error instanceof SyntaxError ? 'Invalid JSON' : error.message)
    process.exitCode = 2
  }
}
