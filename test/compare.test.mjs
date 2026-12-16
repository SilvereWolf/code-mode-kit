import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compare } from '../bin/compare.mjs'

const sample = () => JSON.parse(readFileSync(new URL('../templates/pairs.json', import.meta.url)))[0]

test('candidate has the same evidence, including missing items', () => {
  const b = sample()
  b.id = 'second'
  b.candidate.metrics.totalTokens = 1450
  const report = compare([sample(), b])
  assert.equal(report.evidenceMatches, true)
  assert.equal(report.totals.calls.reductionPct, 0)
  assert.equal(report.totals.totalTokens.reductionPct, 8.85)
})

test('losing evidence is flagged for either route, even when both agree', () => {
  const row = sample()
  for (const sample of [row.direct, row.candidate]) delete sample.evidence.missing
  const r = compare([row])
  assert.equal(r.evidenceMatches, false)
  assert.equal(r.mismatches.length, 2)
})

test('no percentages against a zero baseline', () => {
  const row = sample()
  row.direct.metrics.calls = 0
  assert.equal(compare([row]).totals.calls.reductionPct, null)
})

test('rejects mismatched metrics, unknown fields, duplicates and invalid values', () => {
  const row = sample()
  assert.throws(() => compare([row, row]))
  assert.throws(() => compare([]))
  delete row.candidate.metrics.calls
  assert.throws(() => compare([row]))
  row.candidate.metrics.calls = -12
  assert.throws(() => compare([row]))
  row.candidate.metrics.calls = 2
  row.candidate.metrics.lag = 0
  assert.throws(() => compare([row]))
})
