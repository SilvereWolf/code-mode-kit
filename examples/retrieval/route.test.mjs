import assert from 'node:assert/strict'
import test from 'node:test'
import { retrieve } from './route.mjs'

const access = { scope: 'reminders@r2', source: true, graph: true, notes: true }
const where = 'Where is schedule defined?'
const callers = 'What calls schedule?'
const why = 'Where is schedule defined and why was it changed?'

test('one definition uses just the cited source', () => {
  const result = retrieve(where, access)
  assert.equal(result.route, 'direct')
  assert.equal(result.coverage, 'complete')
  assert.deepEqual(result.reads, ['source'])
  assert.deepEqual(result.evidence, [
    { source: 'reminders@r2/src/timer.js#L1', text: 'function schedule(delay = 60) { return delay }' }
  ])
})

test('a compound question keeps its second clause and includes the change note', () => {
  const result = retrieve(why, access)
  assert.equal(result.route, 'packet')
  assert.equal(result.question, why)
  assert.equal(result.coverage, 'incomplete')
  assert.deepEqual(result.reads, ['source', 'notes'])
  assert.deepEqual(result.evidence.map(item => item.source), [
    'reminders@r2/src/timer.js#L1', 'reminders@r2/changes.md#L4'
  ])
})

test('a second sentence or leading context cannot be discarded', () => {
  for (const question of [where + ' Why?', 'Explain the change. ' + callers]) {
    const result = retrieve(question, access)
    assert.equal(result.route, 'packet')
    assert.equal(result.question, question)
  }
})

test('scope mismatch or missing source permission stops before any read', () => {
  for (const policy of [undefined, { ...access, scope: 'other@r2' }, { ...access, source: 'false' }]) {
    const result = retrieve(callers, policy)
    assert.equal(result.route, 'stop')
    assert.deepEqual(result.reads, [])
    assert.deepEqual(result.evidence, [])
  }
})

test('a request for more detail cannot grant permission to read notes', () => {
  const result = retrieve(why + ' Read notes.', { ...access, notes: false })
  assert.equal(result.coverage, 'incomplete')
  assert.deepEqual(result.reads, ['source'])
  assert.deepEqual(result.evidence.map(item => item.source), ['reminders@r2/src/timer.js#L1'])
  assert.ok(result.gaps.some(gap => /notes/i.test(gap)))
})

test('missing definitions report a gap and never guess from broader sources', () => {
  const result = retrieve('Where is reschedule defined?', access)
  assert.equal(result.coverage, 'incomplete')
  assert.deepEqual(result.reads, ['source'])
  assert.deepEqual(result.evidence, [])
  assert.ok(result.gaps.length)
})

test('overlong or empty requests stop before lookup', () => {
  for (const question of [' ', 'Q'.repeat(513)]) {
    const result = retrieve(question, access)
    assert.equal(result.route, 'stop')
    assert.deepEqual(result.reads, [])
    assert.deepEqual(result.evidence, [])
  }
})

test('the evidence limit is visible when it cuts off matches', () => {
  const result = retrieve('Compare schedule, remind and snooze', access)
  assert.equal(result.coverage, 'incomplete')
  assert.equal(result.evidence.length, 3)
  assert.ok(result.gaps.some(gap => /limit/i.test(gap)))
})

test('fresh call edges cite their verified source lines', () => {
  const result = retrieve(callers, access)
  assert.equal(result.route, 'graph')
  assert.equal(result.coverage, 'complete')
  assert.deepEqual(result.reads, ['graph', 'source'])
  assert.deepEqual(result.evidence.map(item => item.source), [
    'reminders@r2/src/timer.js#L2', 'reminders@r2/src/timer.js#L3'
  ])
})

test('a stale, foreign, missing or broken graph falls back only to approved source lines', () => {
  for (const graph of [
    null, { scope: 'reminders@r1' }, { scope: 'other@r2' },
    { scope: access.scope, calls: [{ from: 'bogus', to: 'schedule' }] }
  ]) {
    const result = retrieve(callers, { ...access, scan: true }, graph)
    assert.equal(result.route, 'scan')
    assert.equal(result.coverage, 'incomplete')
    assert.deepEqual(result.reads, ['graph', 'source'])
    assert.ok(result.gaps.some(gap => /graph/i.test(gap)))
    assert.deepEqual(result.evidence.map(item => item.source), [
      'reminders@r2/src/timer.js#L2', 'reminders@r2/src/timer.js#L3'
    ])
  }
})

test('no approved scan means a missing graph must stop', () => {
  const result = retrieve(callers, access, null)
  assert.equal(result.route, 'stop')
  assert.deepEqual(result.reads, ['graph'])
  assert.deepEqual(result.evidence, [])
})

test('a scan without graph consent cites only text matches', () => {
  const policy = { ...access, graph: false, scan: true }
  assert.deepEqual(retrieve(callers, policy).reads, ['source'])
  const result = retrieve('What calls hedule?', policy)
  assert.equal(result.route, 'scan')
  assert.equal(result.coverage, 'incomplete')
  assert.deepEqual(result.evidence, [])
  assert.ok(result.gaps.some(gap => /no match/i.test(gap)))
})

test('partial indexes cannot justify complete coverage', () => {
  const graph = { scope: access.scope, complete: false, calls: [{ from: 'remind', to: 'schedule' }] }
  assert.equal(retrieve(callers, access, graph).route, 'stop')
})

test('links must point to a real call in this revision before they can be cited', () => {
  const graph = { scope: access.scope, complete: true, calls: [{ from: 'remind', to: 'snooze' }] }
  const result = retrieve('What calls snooze?', access, graph)
  assert.equal(result.route, 'stop')
  assert.deepEqual(result.evidence, [])
})

test('the demo prints distinct routes, including a stale index and the same query without scan consent', async () => {
  const { execFileSync } = await import('node:child_process')
  const { fileURLToPath } = await import('node:url')
  const demo = fileURLToPath(new URL('./demo.mjs', import.meta.url))
  const results = JSON.parse(execFileSync(process.execPath, [demo], { encoding: 'utf8' }))
  assert.deepEqual(results.map(item => item.route), ['direct', 'graph', 'packet', 'scan', 'stop'])
  assert.match(results[3].gaps.join(' '), /stale/i)
  assert.deepEqual(results[4].reads, ['graph'])
})

test('duplicated edges cannot become two pieces of evidence', () => {
  const edge = { from: 'remind', to: 'schedule' }
  const graph = { scope: access.scope, complete: true, calls: [edge, edge] }
  const result = retrieve(callers, access, graph)
  assert.equal(result.coverage, 'incomplete')
  assert.deepEqual(result.evidence, [])
})

test('graph scope mismatch and missing graph are distinct from an older revision', () => {
  for (const [graph, reason] of [[null, /missing/i], [{ scope: 'other@r2' }, /scope/i], [{ scope: 'reminders@r1' }, /stale/i]]) {
    const result = retrieve(callers, { ...access, scan: true }, graph)
    assert.match(result.gaps[0], reason)
  }
})
