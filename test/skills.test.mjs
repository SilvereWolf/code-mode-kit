import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

for (const name of ['code-mode', 'adaptive-retrieval']) {
  test(name + ' ships matching local instructions and a two-file upload', () => {
    const file = path => readFileSync(new URL('../' + path, import.meta.url))
    const local = suffix => file('.agents/skills/' + name + '/' + suffix)
    const skill = local('SKILL.md').toString()
    assert.ok(skill.startsWith('---\nname: ' + name + '\ndescription: '))
    assert.match(skill, /\(references\/pilot\.md\)/)
    assert.ok(local('agents/openai.yaml').toString().includes('$' + name))
    // Our deterministic upload builder uses two stored entries, no extra fields.
    const zip = file('packages/' + name + '.zip')
    let i = 0
    for (const suffix of ['SKILL.md', 'references/pilot.md']) {
      assert.equal(zip.readUInt32LE(i), 0x04034b50)
      assert.equal(zip.readUInt16LE(i + 8), 0)
      const length = zip.readUInt32LE(i + 18)
      const start = i + 30
      const end = start + zip.readUInt16LE(i + 26)
      assert.equal(zip.subarray(start, end).toString(), name + '/' + suffix)
      const body = end + zip.readUInt16LE(i + 28)
      i = body + length
      assert.deepEqual(zip.subarray(body, i), local(suffix))
    }
    assert.equal(zip.readUInt32LE(i), 0x02014b50)
    assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50)
    assert.equal(zip.readUInt16LE(zip.length - 12), 2)
  })
}
