import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs, promisify } from 'node:util'

const maxRuns = 5
const maxJobs = 20
const parallel = 2
const bytes = value => Buffer.byteLength(JSON.stringify(value))
const positiveId = n => Number.isSafeInteger(n) && n > 0
const outcomes = new Set(['success', 'failure', 'timed_out', 'action_required',
  'cancelled', 'skipped', 'neutral', 'startup_failure'])

function validInput(repo, sha) {
  return typeof repo === 'string' && /^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_.-]{1,100}$/i.test(repo)
    && !['.', '..'].includes(repo.split('/')[1])
    && typeof sha === 'string' && /^[a-f0-9]{40}$/i.test(sha)
}

function fullPage(data, list, limit) {
  const rows = data?.[list]
  return Array.isArray(rows) && rows.length === data.total_count
    && rows.length > 0 && rows.length <= limit
    && rows.every(row => positiveId(row?.id))
    && new Set(rows.map(row => row.id)).size === rows.length
}

function finished(row, sha) {
  return row.head_sha === sha && row.status === 'completed'
    && outcomes.has(row.conclusion) && typeof row.name === 'string' && row.name.trim() !== ''
}

// The host supplies two narrow read operations. Only validated numeric IDs reach readJobs.
export async function review({ repo, sha, readRuns, readJobs, offline = false, attemptScoped = false }) {
  if (!validInput(repo, sha)) throw new TypeError('Expected OWNER/REPO and a full commit SHA')
  sha = sha.toLowerCase()
  const metrics = { calls: 0, inputBytes: 0 }
  const issues = []
  const runs = []
  const read = async (fn, ...args) => {
    metrics.calls++
    const data = await fn(...args)
    metrics.inputBytes += bytes(data)
    return data
  }

  async function inspect(run) {
    if (!finished(run, sha) || !positiveId(run.run_attempt)
        || typeof run.repository?.full_name !== 'string'
        || run.repository.full_name.toLowerCase() !== repo.toLowerCase()) {
      return { issue: 'Run ' + run.id + ' is unfinished, malformed or out of scope' }
    }
    const { id, run_attempt: attempt } = run
    const record = {
      id, attempt, name: run.name.slice(0, 100), conclusion: run.conclusion,
      source: offline ? 'fixture.json#/jobs/' + id
        : `https://github.com/${repo}/actions/runs/${id}/attempts/${attempt}`
    }
    // Missing job evidence cannot invalidate the run's independently observed conclusion.
    const gap = issue => ({ issue, run: { ...record, jobCount: null, exceptions: null } })
    let page
    try {
      page = await read(readJobs, id, attempt, maxJobs)
    } catch {
      return gap('Could not retrieve jobs for run ' + id)
    }
    // GitHub's attempt-specific endpoint can omit run_attempt on individual jobs.
    const matches = job => job.run_attempt === attempt
      || (attemptScoped && !Object.hasOwn(job, 'run_attempt'))
    if (!fullPage(page, 'jobs', maxJobs) || !page.jobs.every(job =>
      finished(job, sha) && job.run_id === id && matches(job))) {
      return gap('Incomplete or mismatched job evidence for run ' + id)
    }
    return { run: {
      ...record,
      jobCount: page.jobs.length,
      exceptions: page.jobs.filter(job => job.conclusion !== 'success').map(job =>
        ({ id: job.id, name: job.name.slice(0, 100), conclusion: job.conclusion }))
    } }
  }

  let page
  try {
    page = await read(readRuns, repo, sha, maxRuns)
  } catch {
    issues.push('Could not list runs. Check gh authentication and Actions read access.')
  }
  if (!issues.length && !fullPage(page, 'workflow_runs', maxRuns)) {
    issues.push('Missing, invalid or partial workflow list. Limit is ' + maxRuns + ' runs.')
  }
  if (!issues.length) {
    for (let i = 0; i < page.workflow_runs.length; i += parallel) {
      const batch = page.workflow_runs.slice(i, i + parallel)
      for (const result of await Promise.all(batch.map(inspect))) {
        if (result.issue) issues.push(result.issue)
        if (result.run) runs.push(result.run)
      }
    }
  }
  const evidence = { mode: offline ? 'fixture' : 'github', repo, sha,
    coverage: issues.length ? 'incomplete' : 'complete', issues, runs }
  return { ...evidence, metrics: { ...metrics, evidenceBytes: bytes(evidence) } }
}

const runFile = promisify(execFile)
async function get(path) {
  const { stdout } = await runFile('gh', ['api', '--hostname', 'github.com', '--method', 'GET', path],
    { timeout: 15_000, maxBuffer: 2_000_000, env: { ...process.env, GH_PROMPT_DISABLED: '1' } })
  return JSON.parse(stdout)
}

export async function demo() {
  const data = JSON.parse(await readFile(new URL('./fixture.json', import.meta.url), 'utf8'))
  return review({ repo: data.repo, sha: data.sha, offline: true,
    readRuns: () => data.runs, readJobs: id => data.jobs[id] })
}

async function main(args) {
  if (!args.length) return demo()
  const { values: { repo, sha } } = parseArgs({ args, options: {
    repo: { type: 'string' }, sha: { type: 'string' }
  } })
  return review({ repo, sha, attemptScoped: true,
    readRuns: (name, head, limit) =>
      get(`/repos/${name}/actions/runs?head_sha=${head}&per_page=${limit}`),
    readJobs: (id, attempt, limit) =>
      get(`/repos/${repo}/actions/runs/${id}/attempts/${attempt}/jobs?per_page=${limit}`)
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const report = await main(process.argv.slice(2))
    console.log(JSON.stringify(report, null, 2))
    if (report.coverage !== 'complete') process.exitCode = 1
  } catch {
    console.error('Usage: node examples/github/review.mjs [--repo OWNER/REPO --sha FULL_SHA]')
    process.exitCode = 2
  }
}
