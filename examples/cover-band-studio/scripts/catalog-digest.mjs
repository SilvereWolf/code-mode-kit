import { createHash } from 'node:crypto';
import { open, stat } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const maxBytes = 8 * 1024 * 1024;
const maxRows = 100_000;
const maxExamples = 5;

// Mirror the lookup normalization in dist/online-song-search.js.
const normalize = s => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const text = s => typeof s === 'string' && s.length <= 512 && !/[\x00-\x1f\x7f]/.test(s);

// Match the current online-tab-file routes in server/catalog-worker.js.
// A provider label in the UI is insufficient evidence of an available file route.
function supported(id) {
  return text(id) && id.length <= 240 && (
    /^gpt:[a-z0-9-]+\/[a-z0-9-]+$/.test(id) ||
    /^gptv:[a-z0-9-]+\/[a-z0-9-]+-\d+$/.test(id) ||
    (/^[a-z0-9][a-z0-9%-]{0,200}$/i.test(id) && !/%(?![a-f0-9]{2})|%(?:2f|5c|2e|25)/i.test(id))
  );
}

export function inspectCatalog(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > maxRows) throw Error('Unsupported index size');
  const ids = new Map(), songs = new Map(), titles = new Map();
  const findings = Object.fromEntries([
    'invalidMetadata', 'unsupportedId', 'repeatedId', 'conflictingId', 'alternateEntry', 'ambiguousTitle'
  ].map(k => [k, { count: 0, examples: [] }]));
  function flag(key, ...indexes) {
    const group = findings[key];
    group.count++;
    if (group.examples.length < maxExamples) group.examples.push(indexes);
  }

  for (const [i, row] of rows.entries()) {
    if (!Array.isArray(row) || row.length !== 3 || !text(row[1]) || !text(row[2])) {
      flag('invalidMetadata', i);
      continue;
    }
    const [id, rawTitle, rawArtist] = row;
    const title = normalize(rawTitle), artist = normalize(rawArtist);
    if (!title || !artist) {
      flag('invalidMetadata', i);
      continue;
    }
    if (!supported(id)) {
      flag('unsupportedId', i);
      continue;
    }
    const key = title + '|' + artist;
    const original = ids.get(id);
    if (original) {
      flag(original.key === key ? 'repeatedId' : 'conflictingId', original.index, i);
      continue;
    }
    ids.set(id, { key, index: i });
    if (songs.has(key)) {
      flag('alternateEntry', songs.get(key), i);
      continue;
    }
    songs.set(key, i);
    if (titles.has(title)) flag('ambiguousTitle', titles.get(title), i);
    else titles.set(title, i);
  }
  return {
    coverage: findings.invalidMetadata.count || findings.unsupportedId.count || findings.conflictingId.count
      ? 'incomplete' : 'complete',
    rows: rows.length, distinctSupportedIds: ids.size, distinctSearchKeys: songs.size,
    findings, maxExamples,
  };
}

export async function inspectFile(file) {
  if (!(await stat(file)).isFile()) throw Error('Expected regular file');
  const handle = await open(file, 'r');
  try {
    const info = await handle.stat();
    if (!info.isFile() || !info.size || info.size > maxBytes) throw Error('Unsupported size');
    const buffer = Buffer.alloc(info.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== info.size) throw Error('File size changed');
    const bytes = buffer.subarray(0, offset);
    const rows = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    return { sha256: createHash('sha256').update(bytes).digest('hex'),
      inputBytes: offset, ...inspectCatalog(rows) };
  } finally {
    await handle.close();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const args = process.argv.slice(2);
  try {
    if (args.length && (args.length !== 2 || args[0] !== '--index')) throw Error('Usage');
    const fixture = new URL('../tests/fixtures/code-mode-catalog.json', import.meta.url);
    const evidence = await inspectFile(args.length ? args[1] : fixture);
    console.log(JSON.stringify({ mode: args.length ? 'local' : 'fixture', ...evidence }));
    if (evidence.coverage !== 'complete') process.exitCode = 1;
  } catch {
    console.error('Supply a readable JSON catalog. Usage: node scripts/catalog-digest.mjs [--index FILE]');
    process.exitCode = 2;
  }
}
