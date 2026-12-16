import { readFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import { pathToFileURL } from 'node:url'

const fields = ['elapsedMs', 'calls', 'modelTurns', 'resultBytes', 'totalTokens', 'costMicros']
const object = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value)

export function compare(rows) {
  if (!Array.isArray(rows) || !rows.length) throw Error('Provide at least one matched pair')
  const seen = new Set()
  const mismatches = []
  const totals = {}
  for (const row of rows) {
    if (!object(row) || typeof row.id !== 'string' || !row.id.trim() || seen.has(row.id)) {
      throw Error('Each pair needs a distinct nonempty id')
    }
    const { id, expected, direct, candidate } = row
    seen.add(id)
    if (!object(expected) || !Object.keys(expected).length) throw Error('Missing reference evidence')
    for (const [route, sample] of Object.entries({ direct, candidate })) {
      if (!object(sample) || !object(sample.metrics) || !Object.keys(sample.metrics).length) {
        throw Error('Both routes need metrics')
      }
      if (!isDeepStrictEqual(expected, sample.evidence)) mismatches.push({ id, route })
      for (const [key, value] of Object.entries(sample.metrics)) {
        if (!fields.includes(key) || !Number.isSafeInteger(value) || value < 0) {
          throw Error('Use known metrics with nonnegative integer values')
        }
        totals[key] ??= { direct: 0, candidate: 0, samples: 0 }
        totals[key][route] += value
        totals[key].samples++
        if (!Number.isSafeInteger(totals[key][route])) throw Error('Metric total overflow')
      }
    }
  }
  for (const metric of Object.values(totals)) {
    if (metric.samples !== rows.length * 2) throw Error('Use the same metrics for every route and pair')
    delete metric.samples
    metric.reductionPct = metric.direct === 0 ? null
      : Math.round(10000 * (1 - metric.candidate / metric.direct)) / 100
  }
  return { pairs: rows.length, evidenceMatches: !mismatches.length, mismatches, totals }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    if (process.argv.length !== 3) throw Error('Usage: node bin/compare.mjs path/to/pairs.json')
    const report = compare(JSON.parse(await readFile(process.argv[2], 'utf8')))
    console.log(JSON.stringify(report, null, 2))
    if (!report.evidenceMatches) process.exitCode = 1
  } catch (error) {
    console.error(error instanceof SyntaxError ? 'Invalid JSON' : error.message)
    process.exitCode = 2
  }
}
