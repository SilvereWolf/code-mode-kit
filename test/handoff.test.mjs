import test from 'node:test'
import assert from 'node:assert/strict'
import { prepareHandoff } from '../bin/handoff.mjs'

const now = '2026-12-19T20:00:00Z'
const revision = 'r-43'
const ticket = () => ({
  scope: { project: 'demo', revision },
  ticket: 'NATIVE-17',
  nextStep: 'Verify Reduce Motion in the installed app.',
  refs: [
    { id: 'spec-17', kind: 'spec', required: true, revision },
    { id: 'decision-2', kind: 'adr', required: false, revision },
    { id: 'ci-432', kind: 'evidence', required: false, revision }
  ],
  checks: [
    { id: 'ANIM-01', state: 'failed', source: 'ci-432' },
    { id: 'ANIM-02', state: 'unknown' }
  ]
})
const expectedScope = { project: 'demo', revision }
const approved = () => ticket().refs.map(ref => ({
  id: ref.id, scope: { ...expectedScope }, state: 'authorized', checkedAt: now,
  expiresAt: '2026-12-19T20:05:00Z', raw: 'not-for-context'
}))
const options = overrides => ({ scope: expectedScope, now, ...overrides })

test('ships bounded pointers, next step and non-green checks without raw data', () => {
  const result = prepareHandoff(ticket(), approved(), options())
  assert.equal(result.status, 'ready')
  assert.equal(result.coverage, 'complete')
  assert.equal(result.handoff.nextStep, ticket().nextStep)
  assert.deepEqual(result.handoff.checks, ticket().checks)
  assert.deepEqual(result.handoff.refs, ticket().refs)
  assert.ok(!JSON.stringify(result).includes('not-for-context'))
})

for (const [label, adjust, reason] of [
  ['stale revision', o => { o.scope.revision = 'r-42' }, 'stale-revision'],
  ['cross-project', o => { o.scope.project = 'other' }, 'wrong-project'],
  ['revoked', o => { o.state = 'revoked' }, 'revoked'],
  ['denied', o => { o.state = 'denied' }, 'denied'],
  ['expired', o => { o.expiresAt = now }, 'not-current'],
  ['future authorization', o => { o.checkedAt = '2026-12-19T20:01:00Z' }, 'not-current'],
  ['old authorization', o => { o.checkedAt = '2026-12-19T19:50:00Z' }, 'not-current']
]) {
  test('required ' + label + ' stops without a payload', () => {
    const obs = approved()
    adjust(obs[0])
    const result = prepareHandoff(ticket(), obs, options())
    assert.equal(result.status, 'blocked')
    assert.equal(result.coverage, 'incomplete')
    assert.equal(result.handoff, null)
    assert.deepEqual(result.gaps, [{ kind: 'spec', reason }])
  })
}
test('missing required observation stops', () => {
  const result = prepareHandoff(ticket(), approved().slice(1), options())
  assert.equal(result.status, 'blocked')
  assert.deepEqual(result.gaps, [{ kind: 'spec', reason: 'missing' }])
})
test('optional revoked evidence is omitted without hiding its failed check', () => {
  const obs = approved()
  obs[2].state = 'revoked'
  const result = prepareHandoff(ticket(), obs, options())
  assert.equal(result.status, 'ready')
  assert.equal(result.coverage, 'incomplete')
  assert.deepEqual(result.gaps, [{ kind: 'evidence', reason: 'revoked' }])
  assert.deepEqual(result.handoff.checks, [
    { id: 'ANIM-01', state: 'failed' }, { id: 'ANIM-02', state: 'unknown' }
  ])
  assert.ok(!JSON.stringify(result).includes('ci-432'))
})
test('byte and reference overruns block instead of dropping a failure', () => {
  for (const budget of [{ maxBytes: 240 }, { maxRefs: 2 }]) {
    const result = prepareHandoff(ticket(), approved(), options(budget))
    assert.equal(result.status, 'blocked')
    assert.equal(result.handoff, null)
    assert.ok(result.gaps[0].reason.endsWith('-limit'))
  }
})
test('untrusted ticket cannot move the project/revision or smuggle unmanaged data', () => {
  const other = ticket()
  other.scope.revision = 'r-42'
  assert.equal(prepareHandoff(other, approved(), options()).status, 'blocked')
  const bad = ticket()
  bad.refs[0].id = '/outside/secret.env'
  assert.throws(() => prepareHandoff(bad, approved(), options()), /Invalid reference/)
  const dups = approved()
  assert.throws(() => prepareHandoff(ticket(), [dups[0], ...dups], options()), /Duplicate authorization/)
  const noSpec = ticket()
  noSpec.refs.shift()
  assert.throws(() => prepareHandoff(noSpec, approved(), options()), /requires a spec/)
})

test('lost pass evidence becomes unknown rather than inventing a green check', () => {
  const request = ticket()
  request.checks[0].state = 'passed'
  const obs = approved()
  obs[2].state = 'unavailable'
  const result = prepareHandoff(request, obs, options())
  assert.equal(result.coverage, 'incomplete')
  assert.deepEqual(result.handoff.checks[0], { id: 'ANIM-01', state: 'unknown' })
})
