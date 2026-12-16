import { test } from 'node:test'
import assert from 'node:assert/strict'
import { main, review } from './review.mjs'

const program = { type: 'program', call_id: 'p', fingerprint: 'opaque', code: '/* never run locally */' }
const caller = { type: 'program', caller_id: 'p' }
const call = name => ({ type: 'function_call', name, call_id: 'id_' + name, caller, arguments: '{}' })
const required = call('required_checks')
const observed = call('observed_checks')
const result = { failed: ['lint'], missing: ['ui'] }
const evidence = { type: 'program_output', status: 'completed', call_id: 'p', result: JSON.stringify(result) }
const final = { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: JSON.stringify(result) }] }
const done = (...output) => ({ status: 'completed', output })
const env = { OPENAI_API_KEY: 'test-only', OPENAI_MODEL: 'mock-model' }

test('requires explicit opt-in, credentials and model before any request', async () => {
  const block = () => assert.fail('network call')
  assert.equal((await main([], env, block)).mode, 'offline preview')
  await assert.rejects(main(['--live'], { OPENAI_MODEL: 'test' }, block), /OPENAI_API_KEY/)
  await assert.rejects(main(['--live'], { OPENAI_API_KEY: 'test' }, block), /OPENAI_MODEL/)
  await assert.rejects(main(['--live', '--force'], env, block), /Usage/)
})

test('mocked HTTP flow replays all items, preserves nested caller and awaits the final answer', async () => {
  const first = done({ type: 'reasoning', encrypted_content: 'encrypted' }, program, required, observed)
  const replies = [first, done(evidence), done(final)]
  const sent = []
  const report = await main(['--live'], env, async (url, opts) => {
    assert.equal(url, 'https://api.openai.com/v1/responses')
    assert.equal(opts.redirect, 'error')
    sent.push(JSON.parse(opts.body))
    return Response.json(replies.shift())
  })
  for (const payload of sent) {
    assert.equal(payload.store, false)
    assert.deepEqual(payload.include, ['reasoning.encrypted_content'])
  }
  assert.equal(sent[0].tools[0].type, 'programmatic_tool_calling')
  assert.equal(sent[0].model, 'mock-model')
  for (const tool of sent[0].tools.slice(1)) assert.deepEqual(tool.allowed_callers, ['programmatic'])
  assert.deepEqual(sent[1].input.slice(1, 5), first.output)
  const outputs = sent[1].input.slice(5)
  assert.deepEqual(outputs.map(x => x.call_id), [required.call_id, observed.call_id])
  for (const out of outputs) {
    assert.equal(out.type, 'function_call_output')
    assert.deepEqual(out.caller, caller)
    assert.ok(JSON.parse(out.output))
  }
  assert.deepEqual(sent[2].input.at(-1), evidence)
  assert.deepEqual(report, { mode: 'live', model: 'mock-model', requests: 3, reads: [required.name, observed.name], result })
})

test('one program may pause for reads on separate API turns', async () => {
  const turns = [done(program, required), done(observed), done(evidence, final)]
  assert.deepEqual((await review(() => turns.shift())).result, result)
})

test('requires nonempty string call IDs and fingerprints, and string arguments', async () => {
  for (const bad of [null, 1, ' ', ['id'], {}]) {
    for (const field of ['call_id', 'fingerprint']) {
      await assert.rejects(review(() => done({ ...program, [field]: bad })), /Invalid or additional program/)
    }
    await assert.rejects(review(() => done(program, { ...required, call_id: bad })), /Unknown or repeated read/)
  }
  await assert.rejects(review(() => done(program, { ...required, arguments: ['{}'] })), /Expected empty arguments/)
  const turns = [done(program, required, observed), done({ ...evidence, result: [evidence.result] })]
  await assert.rejects(review(() => turns.shift()), /Expected a JSON result/)
})

test('rejects unauthorized, duplicate, direct or malformed calls', async () => {
  for (const invalid of [call('write'), required, { ...observed, caller: null },
    { ...observed, caller: { type: 'program', caller_id: 'other' } },
    { ...observed, arguments: '{"repo":"other"}' }, { ...observed, call_id: required.call_id }]) {
    await assert.rejects(review(() => done(program, required, invalid)), /Expected|Unknown/)
  }
})

test('fails closed on absent, mismatched, incomplete or incorrect evidence', async () => {
  for (const items of [[final], [{ ...evidence, status: 'incomplete' }], [{ ...evidence, call_id: 'wrong' }],
    [{ ...evidence, result: '{}' }], [evidence, { ...final, content: [{ type: 'refusal' }] }],
    [evidence, { ...final, content: [{ type: 'output_text', text: '{}' }] }]]) {
    const turns = [done(program, required, observed), done(...items)]
    await assert.rejects(review(() => turns.shift()), /evidence|fixture/)
  }
  await assert.rejects(review(() => ({ status: 'incomplete', output: [] })), /Incomplete/)
})

test('bounds continuations and HTTP response sizes, conceals error bodies', async () => {
  let n = 0
  await assert.rejects(review(() => { n++; return done() }), /limit/)
  assert.equal(n, 5)
  await assert.rejects(main(['--live'], env, () => new Response('x'.repeat(524289))), /too large/)
  await assert.rejects(main(['--live'], env, () => new Response('private', { status: 401 })),
    e => e.message.includes('401') && !e.message.includes('private'))
})
