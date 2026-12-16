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
const source = join(kit, '.agents', 'skills', 'code-mode')
const manifest = ['SKILL.md', 'agents/openai.yaml', 'references/pilot.md']
const receipt = '.code-mode-kit.sha256'
const usage = 'node bin/adopt.mjs (--target PATH | --user) [--apply [--update] | --check | --remove]'
const stat = path => lstatSync(path, { throwIfNoEntry: false })
const fail = message => { throw new Error(message) }

function directory(path) {
  const info = stat(path)
  if (info && !info.isDirectory()) fail(`Expected a real directory, refusing ${path}`)
  return Boolean(info)
}

// Check each directory before descending. Ignored files count as extras too.
function validateSource() {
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

function change(dest, installed, desired) {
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
    if (installed) {
      renameSync(dest, old)
      if (verifiedDigest(old) !== installed) fail('Skill changed during operation')
    }
    if (stat(dest)) fail(`Destination appeared during operation at ${dest}`)
    if (desired) renameSync(next, dest)
  } catch (error) {
    if (stat(old)) {
      if (stat(dest)) fail(`Concurrent change. Original skill preserved at ${old}`)
      renameSync(old, dest)
    }
    rmSync(work, { recursive: true })
    throw error
  }
  rmSync(work, { recursive: true })
}

function main() {
  const flag = { type: 'boolean' }
  const { values, tokens } = parseArgs({
    options: { target: { type: 'string' }, user: flag, apply: flag, check: flag, remove: flag, update: flag, help: flag },
    tokens: true,
  })
  if (values.help) {
    console.log(usage, '\nDry run by default. Use an existing project directory or --user for ~/.agents/skills/code-mode.')
    return 0
  }
  const { target, user, apply, check, remove, update } = values
  if ((!user && !target?.trim()) || tokens.filter(t => ['user', 'target'].includes(t.name)).length !== 1 ||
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
      root.split(sep).some(part => ['.agents', '.codex', '.git'].includes(part.toLowerCase()))) {
    fail(`Choose a project root, refusing ${root}`)
  }
  const agents = join(root, '.agents')
  const skills = join(agents, 'skills')
  const dest = join(skills, 'code-mode')
  const installed = directory(agents) && directory(skills) && directory(dest) && verifiedDigest(dest)
  const report = (label, code = 0) => { console.log(`${label}  ${dest}`); return code }

  if (remove) {
    if (!installed) return report('Already absent')
    change(dest, installed, null)
    return report('Removed')
  }
  validateSource()
  const desired = digest(source)
  if (installed === desired) return report('Current')
  if (check) return report(installed ? 'Outdated' : 'Missing', 1)
  if (!apply) return report(installed ? 'Would update with --apply --update' : 'Would install with --apply')
  if (installed && !update) return report('Outdated. Use --apply --update', 1)
  change(dest, installed, desired)
  return report(installed ? 'Updated' : 'Installed')
}

try {
  process.exitCode = main()
} catch (error) {
  console.error(error.message)
  process.exitCode = 2
}
