import test from 'node:test'
import assert from 'node:assert/strict'
import { main, reviewChecks } from './review.mjs'

const expected = { failed: ['lint'], missing: ['ui'] }
const result = JSON.stringify(expected)
const name = 'review_checks'
const args = { revision: 'sample-v1' }
const id = 'call-001'
const env = {
  ANTHROPIC_API_KEY: 'test-claude', ANTHROPIC_MODEL: 'mock',
  GEMINI_API_KEY: 'test-gemini', GEMINI_MODEL: 'mock',
  OPENAI_API_KEY: 'test-openai', OPENAI_MODEL: 'mock'
}

const cases = {
  gemini: {
    url: 'https://generativelanguage.googleapis.com/v1beta/interactions',
    first: { status: 'requires_action', steps: [
      { type: 'thought', signature: 'opaque' }, { type: 'function_call', name, arguments: args, id }
    ] },
    last: { status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: result }] }] },
    verify(first, last, headers) {
      assert.equal(headers['x-goog-api-key'], env.GEMINI_API_KEY)
      assert.equal(first.generation_config.tool_choice, 'any')
      assert.equal(last.generation_config.tool_choice, 'none')
      assert.equal(first.store, false)
      assert.deepEqual(last.input.slice(0, -1), [...first.input, ...this.first.steps])
      assert.deepEqual(last.input.at(-1), { type: 'function_result', call_id: id, name, result: [{ type: 'text', text: result }] })
    }
  },
  claude: {
    url: 'https://api.anthropic.com/v1/messages',
    first: { role: 'assistant', stop_reason: 'tool_use', content: [
      { type: 'text', text: 'Checking' }, { type: 'tool_use', name, id, input: args }
    ] },
    last: { role: 'assistant', stop_reason: 'end_turn', content: [{ type: 'text', text: result }] },
    verify(first, last, headers) {
      assert.equal(headers.Authorization, 'Bearer ' + env.ANTHROPIC_API_KEY)
      assert.equal(headers['anthropic-version'], '2026-10-21')
      assert.deepEqual(last.messages, [...first.messages, { role: 'assistant', content: this.first.content },
        { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: result }] }])
    }
  },
  openai: {
    url: 'https://api.openai.com/v1/responses',
    first: { status: 'completed', output: [
      { type: 'reasoning', encrypted_content: 'opaque' },
      { type: 'function_call', name, call_id: id, arguments: JSON.stringify(args) }
    ] },
    last: { status: 'completed', output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: result }] }] },
    verify(first, last, headers) {
      assert.equal(headers.Authorization, 'Bearer ' + env.OPENAI_API_KEY)
      assert.equal(first.store, false)
      assert.equal(first.tool_choice, 'required')
      assert.equal(last.tool_choice, 'none')
      assert.deepEqual(last.input, [...first.input, ...this.first.output, { type: 'function_call_output', call_id: id, output: result }])
    }
  }
}

test('runs the local function offline and rejects missing opt-in or credentials', async () => {
  const block = () => assert.fail('Unexpected network request')
  assert.deepEqual((await main([], env, block)).result, expected)
  for (const argv of [['openai'], ['--live', 'all'], ['--live', 'constructor'], ['--live', 'claude', 'gemini']]) {
    await assert.rejects(main(argv, env, block), /Usage/)
  }
  for (const provider of Object.keys(cases)) await assert.rejects(main(['--live', provider], {}, block), /API_KEY/)
  await assert.rejects(main(['--live', 'claude'], { ANTHROPIC_API_KEY: 'k' }, block), /MODEL/)
})

test('only the exact read contract is allowed', () => {
  for (const input of [{}, null, { ...args, owner: 'other' }, { revision: 'current' }]) {
    assert.throws(() => reviewChecks(name, input), /scope/)
  }
  assert.throws(() => reviewChecks('write', args), /scope/)
})

for (const [provider, mock] of Object.entries(cases)) {
  test(provider + ' uses two requests, one selected provider and exact replay', async () => {
    const sent = []
    const report = await main(['--live', provider], env, (url, opts) => {
      assert.equal(url, mock.url)
      assert.equal(opts.redirect, 'error')
      assert.ok(opts.signal instanceof AbortSignal)
      const body = JSON.parse(opts.body)
      assert.equal(body.tools[0].name, name)
      assert.equal(body.model, 'mock')
      assert.ok(!opts.body.includes('test-'))
      sent.push(body)
      if (sent.length === 2) mock.verify(sent[0], body, opts.headers)
      return Response.json(sent.length === 1 ? mock.first : mock.last)
    })
    assert.deepEqual(report.result, expected)
    assert.equal(report.requests, 2)
  })

  test(provider + ' fails on duplicate reads, bad IDs, missing calls or altered evidence', async () => {
    const argv = ['--live', provider]
    const duplicate = structuredClone(mock.first)
    const blocks = duplicate.steps || duplicate.output || duplicate.content
    blocks.push(blocks.at(-1))
    await assert.rejects(main(argv, env, () => Response.json(duplicate)), /exactly one/)
    const malformed = JSON.parse(JSON.stringify(mock.first).replace(id, ' '))
    await assert.rejects(main(argv, env, () => Response.json(malformed)), /call ID/)
    await assert.rejects(main(argv, env, () => Response.json(mock.last)))
    const queue = [mock.first, JSON.parse(JSON.stringify(mock.last).replace('lint', 'docs'))]
    await assert.rejects(main(argv, env, () => Response.json(queue.shift())), /differs/)
  })
}

test('rejects large bodies and omits provider error details', async () => {
  const argv = ['--live', 'gemini']
  await assert.rejects(main(argv, env, () => new Response('x'.repeat(524289))), /too large/)
  await assert.rejects(main(argv, env, () => new Response('secret', { status: 401 })),
    e => e.message.includes('401') && !e.message.includes('secret'))
})
