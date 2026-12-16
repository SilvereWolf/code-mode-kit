import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { demo, review } from './review.mjs'

const fixture = JSON.parse(await readFile(new URL('./fixture.json', import.meta.url), 'utf8'))
function setup() {
  const { repo, sha, runs, jobs } = structuredClone(fixture)
  return { runs, jobs, input: { repo, sha, readRuns: () => runs, readJobs: id => jobs[id] } }
}

test('demo reports complete evidence even when a test failed', async () => {
  const { metrics, ...report } = await demo()
  assert.equal(report.mode, 'fixture')
  assert.equal(report.coverage, 'complete')
  assert.equal(report.runs[0].exceptions[0].name, 'Integration tests')
  assert.equal(report.runs[0].exceptions[0].conclusion, 'failure')
  assert.equal(report.runs[1].exceptions.length, 0)
  assert.equal(metrics.calls, 3)
  assert.equal(metrics.evidenceBytes, Buffer.byteLength(JSON.stringify(report)))
  assert.equal(metrics.inputBytes, [fixture.runs, ...Object.values(fixture.jobs)]
    .reduce((n, value) => n + Buffer.byteLength(JSON.stringify(value)), 0))
})

test('invalid input cannot trigger a read', async () => {
  let calls = 0
  for (const [repo, sha] of [['bad/../path', fixture.sha], ['octo/..', fixture.sha],
    ['octo/repo?x=1', fixture.sha], [fixture.repo, 'main'], [fixture.repo, '1234567']]) {
    await assert.rejects(review({ repo, sha, readRuns: () => calls++ }), TypeError)
  }
  assert.equal(calls, 0)
})

test('empty, duplicate and partial run lists block follow-up requests', async () => {
  for (const page of [{ total_count: 0, workflow_runs: [] },
    { ...fixture.runs, total_count: 3 },
    { total_count: 2, workflow_runs: Array(2).fill(fixture.runs.workflow_runs[0]) }]) {
    const report = await review({ ...setup().input, readRuns: () => page })
    assert.equal(report.coverage, 'incomplete')
    assert.equal(report.metrics.calls, 1)
    assert.equal(report.runs.length, 0)
  }
})

test('stale or invalid runs are skipped before calling readJobs', async () => {
  for (const patch of [{ head_sha: 'f'.repeat(40) }, { repository: { full_name: 'other/repo' } },
    { run_attempt: 0 }, { status: 'in_progress' }, { conclusion: null }]) {
    const { runs, input } = setup()
    Object.assign(runs.workflow_runs[0], patch)
    const report = await review(input)
    assert.equal(report.metrics.calls, 2)
    assert.equal(report.coverage, 'incomplete')
    assert.deepEqual(report.runs.map(r => r.id), [102])
  }
})

test('missing, partial, duplicated, stale and unfinished jobs are reported', async () => {
  for (const mutate of [page => { page.total_count++ },
    page => { page.jobs[1].id = page.jobs[0].id },
    ...[{ run_attempt: 1 }, { run_id: 102 }, { head_sha: 'a'.repeat(40) },
      { status: 'queued' }, { conclusion: null }, { run_attempt: undefined }]
      .map(patch => page => Object.assign(page.jobs[0], patch))]) {
    const { input, jobs } = setup()
    mutate(jobs[101])
    const report = await review(input)
    assert.equal(report.coverage, 'incomplete')
    assert.equal(report.runs.length, 2)
    assert.deepEqual(report.runs[0], {
      id: 101, name: 'Build and test', attempt: 2, conclusion: 'failure',
      source: 'https://github.com/example/demo/actions/runs/101/attempts/2',
      jobCount: null, exceptions: null
    })
    assert.match(report.issues[0], /101/)
  }
})

test('a failed run stays visible when its jobs cannot be retrieved', async () => {
  const { input, jobs } = setup()
  input.readJobs = id => {
    if (id === 101) throw new Error('inaccessible')
    return jobs[id]
  }
  const report = await review(input)
  assert.equal(report.coverage, 'incomplete')
  assert.match(report.issues[0], /101/)
  assert.equal(report.runs[0].conclusion, 'failure')
  assert.equal(report.runs[0].exceptions, null)
  assert.equal(report.runs[0].jobCount, null)
  assert.equal(report.runs[1].jobCount, 1)
})

test('only an attempt-specific connector can supply jobs omitting run_attempt', async () => {
  const { input, jobs } = setup()
  const job = jobs[101].jobs[0]
  delete job.run_attempt
  assert.equal((await review(input)).coverage, 'incomplete')
  input.attemptScoped = true
  assert.equal((await review(input)).coverage, 'complete')
  for (const invalid of [1, null]) {
    job.run_attempt = invalid
    assert.equal((await review(input)).coverage, 'incomplete')
  }
})

test('an upstream failure is visible without raw exception data', async () => {
  const { input, jobs } = setup()
  const fail = () => { throw Error('private data') }
  for (const patch of [{ readRuns: fail }, { readJobs: id => id === 102 ? fail() : jobs[id] }]) {
    const report = await review({ ...input, ...patch })
    assert.equal(report.coverage, 'incomplete')
    assert.doesNotMatch(JSON.stringify(report), /private data/)
  }
})

test('five runs take six reads in bounded batches and use the exact attempt', async () => {
  const { input, runs } = setup()
  const first = runs.workflow_runs[0]
  runs.workflow_runs = Array.from({ length: 5 }, (_, i) => ({ ...first, id: i + 1 }))
  runs.total_count = 5
  let active = 0
  let peak = 0
  input.readJobs = async (id, attempt, limit) => {
    assert.equal(attempt, 2)
    assert.equal(limit, 20)
    peak = Math.max(peak, ++active)
    await new Promise(resolve => setImmediate(resolve))
    active--
    return { total_count: 1, jobs: [{ ...fixture.jobs[101].jobs[1], run_id: id, id: 100 + id }] }
  }
  const report = await review(input)
  assert.equal(report.coverage, 'complete')
  assert.equal(peak, 2)
  assert.equal(report.metrics.calls, 6)
  assert.equal(report.runs[0].source, 'https://github.com/example/demo/actions/runs/1/attempts/2')
  runs.workflow_runs.push({ ...first, id: 6 })
  runs.total_count++
  const over = await review(input)
  assert.equal(over.coverage, 'incomplete')
  assert.equal(over.metrics.calls, 1)
})
