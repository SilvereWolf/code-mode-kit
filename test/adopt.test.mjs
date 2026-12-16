import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync,
  rmSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, parse } from 'node:path'

function fixture(t) {
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'adopt-test-')))
  t.after(() => rmSync(tmp, { recursive: true, force: true }))
  const home = join(tmp, 'mock-home')
  mkdirSync(home)
  const project = join(tmp, 'my project')
  const source = join(tmp, '.agents', 'skills', 'code-mode')
  const dest = join(project, '.agents', 'skills', 'code-mode')
  const cli = join(tmp, 'bin', 'adopt.mjs')
  mkdirSync(project)
  mkdirSync(join(source, 'references'), { recursive: true })
  mkdirSync(join(source, 'agents'))
  mkdirSync(join(tmp, 'bin'))
  copyFileSync(new URL('../bin/adopt.mjs', import.meta.url), cli)
  writeFileSync(join(source, 'SKILL.md'), 'version one')
  writeFileSync(join(source, 'references', 'pilot.md'), 'pilot')
  writeFileSync(join(source, 'agents', 'openai.yaml'), 'agent')
  function run(expected, ...args) {
    const r = spawnSync(process.execPath, [cli, ...args], {
      cwd: tmp, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home },
    })
    assert.equal(r.status, expected, JSON.stringify({ args, stderr: r.stderr, stdout: r.stdout }))
    return r.stdout + r.stderr
  }
  const adopt = (code, ...args) => run(code, '--target', project, ...args)
  return { tmp, home, project, source, dest, run, adopt }
}

test('default preview, install, check, repeat and remove preserve other files', t => {
  const { project, dest, adopt } = fixture(t)
  const instructions = join(project, 'AGENTS.md')
  writeFileSync(instructions, 'keep this')
  assert.match(adopt(0), /Would install/)
  adopt(1, '--check')
  assert.equal(existsSync(join(project, '.agents')), false)
  adopt(0, '--apply')
  assert.equal(readFileSync(join(dest, 'references', 'pilot.md'), 'utf8'), 'pilot')
  assert.equal(readFileSync(join(dest, 'agents', 'openai.yaml'), 'utf8'), 'agent')
  adopt(0, '--check')
  assert.match(adopt(0, '--apply'), /Current/)
  adopt(0, '--remove')
  assert.equal(existsSync(dest), false)
  adopt(0, '--remove')
  assert.equal(readFileSync(instructions, 'utf8'), 'keep this')
})

test('update requires explicit flags and copies revised references', t => {
  const { source, dest, adopt } = fixture(t)
  adopt(0, '--apply')
  writeFileSync(join(source, 'SKILL.md'), 'version two')
  writeFileSync(join(source, 'references', 'pilot.md'), 'new pilot')
  adopt(1, '--check')
  adopt(1, '--apply')
  assert.equal(readFileSync(join(dest, 'SKILL.md'), 'utf8'), 'version one')
  adopt(0, '--apply', '--update')
  adopt(0, '--check')
  assert.equal(readFileSync(join(dest, 'SKILL.md'), 'utf8'), 'version two')
  assert.equal(readFileSync(join(dest, 'references', 'pilot.md'), 'utf8'), 'new pilot')
})

test('rejects extra ignored files and empty folders before installing or updating', t => {
  const { project, source, dest, adopt } = fixture(t)
  for (const file of ['.env', 'agents/.env', 'references/extra.md']) {
    const extra = join(source, file)
    writeFileSync(extra, 'secret-value')
    const result = adopt(2, '--apply')
    assert.match(result, /Unexpected or missing/)
    assert.doesNotMatch(result, /secret-value/)
    assert.equal(existsSync(join(project, '.agents')), false)
    rmSync(extra)
  }
  adopt(0, '--apply')
  writeFileSync(join(source, 'SKILL.md'), 'changed')
  mkdirSync(join(source, 'extras'))
  adopt(2, '--apply', '--update')
  assert.equal(readFileSync(join(dest, 'SKILL.md'), 'utf8'), 'version one')
})

test('rejects missing manifest entries, wrong types, or links under allowed names', t => {
  const { source, dest, adopt } = fixture(t)
  const file = join(source, 'agents', 'openai.yaml')
  rmSync(file)
  adopt(2, '--apply')
  symlinkSync(join(source, 'SKILL.md'), file)
  adopt(2, '--apply')
  rmSync(file)
  mkdirSync(file)
  adopt(2, '--apply')
  rmSync(join(source, 'agents'), { recursive: true })
  adopt(2, '--apply')
  assert.equal(existsSync(dest), false)
})

test('unmanaged and edited skills cannot be overwritten or removed', t => {
  const { dest, adopt } = fixture(t)
  mkdirSync(dest, { recursive: true })
  adopt(2, '--apply', '--update')
  adopt(2, '--remove')
  rmSync(dest, { recursive: true })
  adopt(0, '--apply')
  const file = join(dest, 'references', 'pilot.md')
  writeFileSync(file, 'local edit')
  adopt(2, '--check')
  adopt(2, '--apply', '--update')
  adopt(2, '--remove')
  assert.equal(readFileSync(file, 'utf8'), 'local edit')
})

test('refuses symlinks in project target, destination chain, source and installed tree', t => {
  const { source, tmp, project, dest, run, adopt } = fixture(t)
  const alias = join(tmp, 'shortcut')
  symlinkSync(project, alias, 'dir')
  run(2, '--target', alias, '--apply')
  mkdirSync(join(project, 'child'))
  run(2, '--target', join(alias, 'child'), '--apply')
  const agents = join(project, '.agents')
  symlinkSync(tmp, agents, 'dir')
  adopt(2, '--apply')
  rmSync(agents)
  const link = join(source, 'redirect')
  symlinkSync(project, link, 'dir')
  adopt(2, '--apply')
  rmSync(link)
  adopt(0, '--apply')
  symlinkSync(project, join(dest, 'redirect'), 'dir')
  adopt(2, '--remove')
  assert.ok(existsSync(dest))
})

test('refuses ambiguous options and unsafe roots', t => {
  const { tmp, project, home, run, adopt } = fixture(t)
  run(2, '--apply')
  run(2, '--target', parse(project).root)
  run(2, '--target', home)
  assert.match(run(2, '--target', tmp, '--remove'), /kit itself/)
  run(2, '--target', join(project, 'missing'))
  adopt(2, '--target', project)
  adopt(2, '--user')
  adopt(2, '--apply', '--remove')
  adopt(2, '--update')
  assert.equal(existsSync(join(project, '.agents')), false)
})

test('user mode is independent of project installs and protects local changes', t => {
  const { home, source, dest, run } = fixture(t)
  const copy = join(home, '.agents', 'skills', 'code-mode', 'SKILL.md')
  run(0, '--user')
  assert.equal(existsSync(copy), false)
  run(1, '--user', '--check')
  run(0, '--user', '--apply')
  writeFileSync(join(source, 'SKILL.md'), 'new skill')
  run(0, '--user', '--apply', '--update')
  run(0, '--user', '--check')
  assert.equal(readFileSync(copy, 'utf8'), 'new skill')
  assert.equal(existsSync(dest), false)
  run(0, '--user', '--remove')
  assert.equal(existsSync(copy), false)
  run(0, '--user', '--apply')
  writeFileSync(copy, 'my edits')
  run(2, '--user', '--remove')
  assert.equal(readFileSync(copy, 'utf8'), 'my edits')
})

test('all installs and maintains exactly two destinations, with a shared Gemini and Codex path', t => {
  const { project, source, dest, adopt } = fixture(t)
  const claude = join(project, '.claude', 'skills', 'code-mode')
  const all = (code, ...args) => adopt(code, '--provider', 'all', ...args)
  assert.equal(all(0).match(/Would install/g)?.length, 2)
  all(1, '--check')
  assert.equal(existsSync(claude) || existsSync(dest), false)
  assert.equal(all(0, '--apply').match(/Installed/g)?.length, 2)
  for (const p of ['codex', 'claude', 'gemini']) adopt(0, '--provider', p, '--check')
  assert.equal(existsSync(join(project, '.gemini')), false)
  writeFileSync(join(source, 'SKILL.md'), 'new skill')
  all(1, '--check')
  all(0, '--apply', '--update')
  for (const folder of [claude, dest]) assert.equal(readFileSync(join(folder, 'SKILL.md'), 'utf8'), 'new skill')
  adopt(0, '--provider', 'gemini', '--remove')
  assert.equal(existsSync(dest), false)
  assert.equal(existsSync(claude), true)
  all(0, '--remove')
  assert.equal(existsSync(claude), false)
})

test('personal Claude can be managed independently and preflight prevents a partial install', t => {
  const { home, source, run } = fixture(t)
  const claude = join(home, '.claude', 'skills', 'code-mode', 'SKILL.md')
  const agents = join(home, '.agents')
  run(0, '--user', '--provider', 'claude', '--apply')
  assert.equal(existsSync(claude), true)
  assert.equal(existsSync(agents), false)
  writeFileSync(join(source, 'SKILL.md'), 'revision two')
  run(1, '--user', '--provider', 'all', '--apply')
  assert.equal(existsSync(agents), false)
  run(0, '--user', '--provider', 'all', '--apply', '--update')
  writeFileSync(claude, 'keep local')
  run(2, '--user', '--provider', 'all', '--remove')
  run(0, '--user', '--check')
  assert.equal(readFileSync(claude, 'utf8'), 'keep local')
})

test('all preflights unmanaged copies, aliases, legacy commands and links before writing', t => {
  const { project, dest, adopt } = fixture(t)
  const applyAll = () => {
    adopt(2, '--provider', 'all', '--apply', '--update')
    assert.equal(existsSync(dest), false)
  }
  const claude = join(project, '.claude')
  mkdirSync(join(claude, 'skills', 'code-mode'), { recursive: true })
  applyAll()
  rmSync(claude, { recursive: true })
  symlinkSync(project, claude, 'dir')
  applyAll()
  rmSync(claude)
  mkdirSync(join(claude, 'commands'), { recursive: true })
  writeFileSync(join(claude, 'commands', 'code-mode.md'), 'legacy')
  applyAll()
  rmSync(claude, { recursive: true })
  mkdirSync(join(project, '.gemini', 'skills', 'code-mode'), { recursive: true })
  applyAll()
  assert.equal(existsSync(claude), false)
})

test('rejects invalid provider selection and nested host directories', t => {
  const { project, run, adopt } = fixture(t)
  for (const value of ['constructor', 'chatgpt', 'google', 'unknown']) adopt(2, '--provider', value)
  adopt(2, '--provider', 'codex', '--provider', 'claude')
  for (const folder of ['.claude', '.gemini']) {
    mkdirSync(join(project, folder))
    run(2, '--target', join(project, folder), '--apply')
  }
})
