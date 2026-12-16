#!/usr/bin/env node
import { createHash } from 'node:crypto'
import {
  copyFileSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync,
  realpathSync, renameSync, rmSync, writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const kit = fileURLToPath(new URL('..', import.meta.url))
const skillNames = ['code-mode', 'adaptive-retrieval']
const manifest = ['SKILL.md', 'agents/openai.yaml', 'references/pilot.md']
const receipt = '.code-mode-kit.sha256'
// Gemini CLI and Codex both discover .agents/skills. Never install two copies there.
const locations = {
  codex: ['.agents'],
  gemini: ['.agents'],
  claude: ['.claude'],
  all: ['.agents', '.claude'],
}
const usage = 'node bin/adopt.mjs (--target PATH | --user) [--provider codex|gemini|claude|all] [--skill code-mode|adaptive-retrieval|all] [--apply [--update] | --check | --remove]'
const stat = path => lstatSync(path, { throwIfNoEntry: false })
const fail = message => { throw new Error(message) }

function directory(path) {
  const info = stat(path)
  if (info && !info.isDirectory()) fail(`Expected a real directory, refusing ${path}`)
  return Boolean(info)
}

// Check each directory before descending. Ignored files count as extras too.
function validateSource(source) {
  if (!directory(dirname(dirname(source))) || !directory(dirname(source))) fail('Missing source skill')
  const dirs = ['agents', 'references']
  for (const dir of ['.', ...dirs]) {
    const path = join(source, dir)
    const names = [...manifest, ...dirs].filter(file => dirname(file) === dir).map(file => basename(file))
    if (!directory(path) || readdirSync(path).sort().join('\0') !== names.sort().join('\0')) {
      fail(`Unexpected or missing entries in source skill at ${path}. Expected ${names.join(', ')}`)
    }
  }
  for (const file of manifest) {
    if (!stat(join(source, file))?.isFile()) fail(`Expected a regular source file at ${file}`)
  }
}

// Hash file names, contents and empty directories. Never follow links.
function digest(root) {
  const hash = createHash('sha256')
  function visit(path) {
    for (const name of readdirSync(path).sort()) {
      const item = join(path, name)
      const info = stat(item)
      if (info?.isDirectory()) {
        hash.update(JSON.stringify(['dir', name]))
        visit(item)
        hash.update('end')
      } else if (info?.isFile()) {
        if (path === root && name === receipt) continue
        hash.update(JSON.stringify(['file', name, createHash('sha256').update(readFileSync(item)).digest('hex')]))
      } else fail(`Refusing a link or special file at ${item}`)
    }
  }
  visit(root)
  return hash.digest('hex') + '\n'
}

function verifiedDigest(path) {
  const file = join(path, receipt)
  if (!stat(file)?.isFile()) fail(`Unmanaged skill or missing receipt at ${path}. Leave it intact and review manually.`)
  const actual = digest(path)
  if (readFileSync(file, 'utf8') !== actual) fail(`Local changes detected at ${path}. Review them manually.`)
  return actual
}

function prepare({ source, dest, installed, desired }) {
  const parent = dirname(dest)
  mkdirSync(parent, { recursive: true })
  const work = mkdtempSync(join(parent, '.code-mode-'))
  const next = join(work, 'next')
  const old = join(work, 'old')
  try {
    if (desired) {
      for (const file of manifest) {
        const output = join(next, file)
        mkdirSync(dirname(output), { recursive: true })
        copyFileSync(join(source, file), output)
      }
      writeFileSync(join(next, receipt), desired, { flag: 'wx' })
      verifiedDigest(next)
    }
    return { dest, installed, desired, work, next, old }
  } catch (error) {
    rmSync(work, { recursive: true })
    throw error
  }
}

// Stage every destination before replacing any installed copy.
function change(plans) {
  const stages = []
  try {
    for (const plan of plans) stages.push(prepare(plan))
    for (const stage of stages) {
      const { dest, installed, desired, old, next } = stage
      if (installed) {
        renameSync(dest, old)
        if (verifiedDigest(old) !== installed) fail('Skill changed during operation')
      }
      if (stat(dest)) fail(`Destination appeared during operation at ${dest}`)
      if (desired) {
        renameSync(next, dest)
        stage.applied = true
      }
    }
  } catch (error) {
    const retained = []
    for (const { dest, desired, applied, next, old, work } of stages.reverse()) {
      try {
        if (applied) {
          if (verifiedDigest(dest) !== desired) fail('Concurrent edit')
          renameSync(dest, next)
        }
        if (stat(old)) {
          if (stat(dest)) fail('Concurrent edit')
          renameSync(old, dest)
        }
        rmSync(work, { recursive: true })
      } catch {
        retained.push(work)
      }
    }
    if (retained.length) fail(`${error.message}. Check preserved files at ${retained.join(', ')}`)
    throw error
  }
  for (const { work } of stages) rmSync(work, { recursive: true })
}

function main() {
  const flag = { type: 'boolean' }
  const { values, tokens } = parseArgs({
    options: {
      target: { type: 'string' }, provider: { type: 'string' }, skill: { type: 'string' },
      user: flag, apply: flag, check: flag, remove: flag, update: flag, help: flag,
    },
    tokens: true,
  })
  if (values.help) {
    console.log(usage, '\nDry run by default. The default skill is code-mode. Use --skill all for both skills. Codex (default) and Gemini CLI share .agents/skills. Claude Code uses .claude/skills. Use --provider all for both locations.')
    return 0
  }
  const { target, user, apply, check, remove, update, provider = 'codex', skill = 'code-mode' } = values
  if ((!user && !target?.trim()) || tokens.filter(t => ['user', 'target'].includes(t.name)).length !== 1 ||
      !Object.hasOwn(locations, provider) || tokens.filter(t => t.name === 'provider').length > 1 ||
      (skill !== 'all' && !skillNames.includes(skill)) || tokens.filter(t => t.name === 'skill').length > 1 ||
      [apply, check, remove].filter(Boolean).length > 1 || (update && !apply)) fail(usage)

  const path = resolve(user ? homedir() : target)
  if (!directory(path)) fail(`Project directory does not exist at ${path}`)
  for (let dir = dirname(path); dir !== dirname(dir); dir = dirname(dir)) {
    // macOS exposes temporary directories through these system aliases.
    if (process.platform === 'darwin' && ['/var', '/tmp'].includes(dir) && realpathSync(dir) === '/private' + dir) continue
    directory(dir)
  }
  const root = realpathSync(path)
  if (root === realpathSync(kit)) fail('This is the kit itself. Choose a different project or use --user.')
  if (root === dirname(root) || (!user && root === realpathSync(homedir())) ||
      root.split(sep).some(part => ['.agents', '.codex', '.claude', '.gemini', '.git'].includes(part.toLowerCase()))) {
    fail(`Choose a project root, refusing ${root}`)
  }
  // Preflight every selected skill and provider before staging a single transaction.
  const selected = skill === 'all' ? skillNames : [skill]
  const plans = selected.flatMap(name => {
    const source = join(kit, '.agents', 'skills', name)
    if (!remove) validateSource(source)
    const desired = remove ? null : digest(source)
    return locations[provider].map(folder => {
      const agents = join(root, folder)
      const skills = join(agents, 'skills')
      const dest = join(skills, name)
      const installed = directory(agents) && directory(skills) && directory(dest) ? verifiedDigest(dest) : null
      if (!remove) {
        const alternate = folder === '.agents'
          ? join(root, '.gemini', 'skills', name)
          : join(root, '.claude', 'commands', name + '.md')
        if (stat(alternate)) fail(`Conflicting skill or command at ${alternate}. Review manually before installing.`)
      }
      return { source, dest, installed, desired }
    })
  })
  const pending = plans.filter(p => p.installed !== p.desired)
  const blocked = apply && !update && pending.some(p => p.installed)
  if (!blocked && (apply || remove)) change(pending)
  for (const { dest, installed, desired } of plans) {
    let label
    if (installed === desired) label = remove ? 'Already absent' : 'Current'
    else if (remove) label = 'Removed'
    else if (check) label = installed ? 'Outdated' : 'Missing'
    else if (!apply) label = installed ? 'Would update with --apply --update' : 'Would install with --apply'
    else if (blocked) label = installed ? 'Outdated. Use --apply --update' : 'Skipped due to outdated copy'
    else label = installed ? 'Updated' : 'Installed'
    console.log(`${label}  ${dest}`)
  }
  return blocked || (check && pending.length) ? 1 : 0
}

try {
  process.exitCode = main()
} catch (error) {
  console.error(error.message)
  process.exitCode = 2
}
