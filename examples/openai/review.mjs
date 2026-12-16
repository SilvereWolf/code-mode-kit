import { isDeepStrictEqual } from 'node:util'
import { pathToFileURL } from 'node:url'

// Only these synthetic records can leave this process. No shell, disk or GitHub tools.
const fixtures = new Map([
  ['required_checks', { names: ['build', 'lint', 'unit', 'ui'] }],
  ['observed_checks', { checks: [
    { name: 'lint', result: 'failed' },
    { name: 'docs', result: 'passed' },
    { name: 'unit', result: 'passed' },
    { name: 'build', result: 'passed' }
  ] }]
])
const expected = { failed: ['lint'], missing: ['ui'] } // Independently known test answer.
const object = properties => ({
  type: 'object', properties, required: Object.keys(properties), additionalProperties: false
})
const string = { type: 'string' }
const list = items => ({ type: 'array', items })
const read = (name, description, output_schema) => ({
  type: 'function', name, description, parameters: object({}), output_schema,
  strict: true, allowed_callers: ['programmatic']
})
const tools = [
  { type: 'programmatic_tool_calling' },
  read('required_checks', 'Read required check names for the fixture.', object({ names: list(string) })),
  read('observed_checks', 'Read check results for the same fixture. Each result is passed or failed.',
    object({ checks: list(object({ name: string, result: string })) }))
]
const prompt = `Use exactly one hosted JavaScript program. In parallel call
tools.required_checks({}) and tools.observed_checks({}) exactly once each.
Compare by name. Ignore non-required checks. Emit text(JSON.stringify({failed, missing}))
once, with sorted arrays of required names that failed or have no record, respectively.
Return identical JSON as your final answer with no other text. Never infer a release decision.`

const nonempty = value => typeof value === 'string' && value.trim().length > 0

function verify(raw) {
  if (!nonempty(raw)) throw Error('Expected a JSON result')
  let parsed
  try { parsed = JSON.parse(raw) } catch { throw Error('Expected a JSON result') }
  if (!isDeepStrictEqual(parsed, expected)) throw Error('Result differs from fixture evidence')
  return parsed
}

// OpenAI runs the program. This host only dispatches the two allowlisted fixture reads.
export async function review(send) {
  const input = [{ role: 'user', content: prompt }]
  const reads = new Set()
  const ids = new Set()
  let program, result
  for (let requests = 1; requests <= 5; requests++) {
    const response = await send({
      store: false, include: ['reasoning.encrypted_content'],
      input: [...input], tools, max_output_tokens: 2048
    })
    if (response.status !== 'completed' || !Array.isArray(response.output)) {
      throw Error('Incomplete API response')
    }
    // Stateless replay must keep program fingerprints, reasoning and caller metadata intact.
    input.push(...response.output)
    const outputs = []
    let final
    for (const item of response.output) {
      switch (item.type) {
        case 'reasoning': break
        case 'program':
          if (program || !nonempty(item.call_id) || !nonempty(item.fingerprint)) {
            throw Error('Invalid or additional program')
          }
          program = item.call_id
          break
        case 'function_call': {
          const { name, caller, call_id } = item
          if (!program || caller?.type !== 'program' || caller.caller_id !== program) {
            throw Error('Expected a call from the active program')
          }
          if (!fixtures.has(name) || reads.has(name) || !nonempty(call_id) || ids.has(call_id) || call_id === program) {
            throw Error('Unknown or repeated read')
          }
          if (typeof item.arguments !== 'string' || !/^\s*\{\s*\}\s*$/.test(item.arguments)) {
            throw Error('Expected empty arguments')
          }
          reads.add(name)
          ids.add(call_id)
          outputs.push({ type: 'function_call_output', call_id, caller, output: JSON.stringify(fixtures.get(name)) })
          break
        }
        case 'program_output':
          if (!program || item.call_id !== program || result || item.status !== 'completed'
              || reads.size !== fixtures.size || outputs.length) throw Error('Missing program evidence')
          result = verify(item.result)
          break
        case 'message':
          if (item.phase === 'commentary') break
          if (!result || final || item.role !== 'assistant' || item.content?.length !== 1
              || item.content[0].type !== 'output_text') throw Error('Missing evidence or invalid final message')
          final = verify(item.content[0].text)
          break
        default: throw Error('Unexpected response item')
      }
    }
    if (final) return { requests, reads: [...reads], result: final }
    input.push(...outputs)
  }
  throw Error('API request limit reached')
}

export async function main(args, env, request = fetch) {
  if (!args.length) return { mode: 'offline preview', fixture: Object.fromEntries(fixtures), expected }
  if (args.length !== 1 || args[0] !== '--live') throw Error('Usage: node examples/openai/review.mjs [--live]')
  const { OPENAI_API_KEY: key, OPENAI_MODEL: model } = env
  if (!key || !/^[!-~]+$/.test(key) || !model?.trim()) throw Error('Set OPENAI_API_KEY and OPENAI_MODEL for paid API access')
  const signal = AbortSignal.timeout(90_000)
  const report = await review(async payload => {
    const response = await request('https://api.openai.com/v1/responses', {
      method: 'POST', redirect: 'error', signal,
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, ...payload })
    })
    if (!response.ok) throw Error('Responses API HTTP ' + response.status + '. Check model support and API access.')
    // Cap the uncompressed response before parsing or replaying it.
    const chunks = []
    let bytes = 0
    for await (const chunk of response.body) {
      bytes += chunk.byteLength
      if (bytes > 512 * 1024) throw Error('Response too large')
      chunks.push(chunk)
    }
    try { return JSON.parse(Buffer.concat(chunks).toString()) } catch { throw Error('Invalid API response') }
  })
  return { mode: 'live', model, ...report }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    console.log(JSON.stringify(await main(process.argv.slice(2), process.env), null, 2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
