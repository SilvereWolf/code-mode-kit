import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectCatalog, inspectFile } from '../scripts/catalog-digest.mjs';

test('distinguishes normalized duplicates, alternate IDs and different artists', async () => {
  const report = await inspectFile(new URL('./fixtures/code-mode-catalog.json', import.meta.url));
  assert.equal(report.coverage, 'complete');
  assert.match(report.sha256, /^[a-f0-9]{64}$/);
  assert.equal(report.distinctSupportedIds, 4);
  assert.equal(report.distinctSearchKeys, 2);
  assert.deepEqual(report.findings.repeatedId.examples, [[0, 1]]);
  assert.deepEqual(report.findings.alternateEntry.examples, [[0, 2], [0, 3]]);
  assert.deepEqual(report.findings.ambiguousTitle.examples, [[0, 4]]);
  assert.doesNotMatch(JSON.stringify(report), /amber|Glass|Skies/i);
});

test('flags collisions and malformed metadata without dropping valid rows', () => {
  const report = inspectCatalog([['a', 'Works', 'One'], ['a', 'Different', 'One'],
    null, ['x', ' ', 'Artist'], ['a'], ['y', 'Real', 11]]);
  assert.equal(report.coverage, 'incomplete');
  assert.deepEqual(report.findings.conflictingId.examples, [[0, 1]]);
  assert.equal(report.findings.invalidMetadata.count, 4);
  assert.equal(report.distinctSupportedIds, 1);
});

test('evaluates the supported catalog routes and bounds returned examples', () => {
  const bad = ['gptv:demo/song', 'gpt:demo//song', 'gtp:demo/song', null, '', 'bad id', 'a%2fb'];
  const report = inspectCatalog(bad.map(id => [id, 'Demo', 'Artist']));
  assert.equal(report.coverage, 'incomplete');
  assert.equal(report.findings.unsupportedId.count, bad.length);
  assert.equal(report.findings.unsupportedId.examples.length, 5);
});

test('rejects empty or oversized inputs and inaccessible files', async () => {
  for (const invalid of [[], null, {}, Array(100001)]) assert.throws(() => inspectCatalog(invalid));
  await assert.rejects(inspectFile(new URL('./fixtures/', import.meta.url)));
  await assert.rejects(inspectFile(new URL('./fixtures/no-such-record.json', import.meta.url)));
});
