import { isDeepStrictEqual } from 'node:util'
import { pathToFileURL } from 'node:url'

// The host owns the records and the comparison. Models can request one known revision.
const scope = { revision: 'sample-v1' }
const tool = {
  name: 'review_checks',
  description: 'Read failed and missing required CI checks for the synthetic sample-v1 revision.'
}
const schema = {
  type: 'object',
  properties: { revision: { type: 'string', enum: [scope.revision] } },
  required: ['revision']
}
const strict = { ...schema, additionalProperties: false }
const prompt = 'Call review_checks exactly once for sample-v1. Return its JSON result verbatim, without markdown or a release decision.'
const user = { role: 'user', content: prompt }
const tokens = 2048

export function reviewChecks(name, args) {
  if (name !== tool.name || !isDeepStrictEqual(args, scope)) throw Error('Tool or revision outside scope')
  const required = ['build', 'lint', 'unit', 'ui']
  const observed = { lint: 'failed', docs: 'passed', unit: 'passed', build: 'passed' }
  return {
    failed: required.filter(check => observed[check] === 'failed'),
    missing: required.filter(check => !Object.hasOwn(observed, check))
  }
}

function parse(raw) {
  if (typeof raw !== 'string') throw Error('Expected JSON text')
  try { return JSON.parse(raw) } catch { throw Error('Invalid JSON') }
}

// Only accept one actionable block per turn. Preserve provider-specific reasoning in replay.
function one(items, type, ignore = []) {
  if (!Array.isArray(items)) throw Error('Missing response items')
  const selected = items.filter(item => !ignore.includes(item?.type))
  if (selected.length !== 1 || selected[0]?.type !== type) throw Error('Expected exactly one ' + type)
  return selected[0]
}

function execute(name, args, id) {
  if (typeof id !== 'string' || !id.trim()) throw Error('Missing tool call ID')
  return JSON.stringify(reviewChecks(name, args))
}

async function gemini(send) {
  const input = [{ type: 'user_input', content: prompt }]
  const body = { store: false, tools: [{ type: 'function', ...tool, parameters: schema }] }
  const config = tool_choice => ({ max_output_tokens: tokens, tool_choice })
  const a = await send({ ...body, input, generation_config: config('any') })
  if (a.status !== 'requires_action') throw Error('Gemini did not request a tool')
  const call = one(a.steps, 'function_call', ['thought'])
  const text = execute(call.name, call.arguments, call.id)
  const result = {
    type: 'function_result', call_id: call.id, name: call.name, result: [{ type: 'text', text }]
  }
  const b = await send({
    ...body, input: [...input, ...a.steps, result], generation_config: config('none')
  })
  if (b.status !== 'completed') throw Error('Incomplete Gemini result')
  return one(one(b.steps, 'model_output', ['thought']).content, 'text').text
}

async function claude(send) {
  // Leave tool choice automatic for Claude models with adaptive thinking.
  const body = { tools: [{ ...tool, input_schema: strict }], max_tokens: tokens }
  const a = await send({ ...body, messages: [user] })
  if (a.stop_reason !== 'tool_use' || a.role !== 'assistant') throw Error('Claude did not request a tool')
  const thinking = ['thinking', 'redacted_thinking']
  const call = one(a.content, 'tool_use', [...thinking, 'text'])
  const content = execute(call.name, call.input, call.id)
  const result = { type: 'tool_result', tool_use_id: call.id, content }
  const b = await send({
    ...body,
    messages: [user, { role: 'assistant', content: a.content }, { role: 'user', content: [result] }]
  })
  if (b.stop_reason !== 'end_turn' || b.role !== 'assistant') throw Error('Incomplete Claude result')
  return one(b.content, 'text', thinking).text
}

async function openai(send) {
  const body = {
    store: false, include: ['reasoning.encrypted_content'], max_output_tokens: tokens,
    tools: [{ type: 'function', ...tool, parameters: strict, strict: true }],
    parallel_tool_calls: false
  }
  const a = await send({ ...body, input: [user], tool_choice: 'required' })
  if (a.status !== 'completed') throw Error('Incomplete OpenAI call')
  const call = one(a.output, 'function_call', ['reasoning'])
  const output = execute(call.name, parse(call.arguments), call.call_id)
  const result = { type: 'function_call_output', call_id: call.call_id, output }
  const b = await send({ ...body, input: [user, ...a.output, result], tool_choice: 'none' })
  if (b.status !== 'completed') throw Error('Incomplete OpenAI result')
  const message = one(b.output, 'message', ['reasoning'])
  if (message.role !== 'assistant') throw Error('Expected assistant message')
  return one(message.content, 'output_text').text
}

const bearer = key => ({ Authorization: 'Bearer ' + key })
const providers = {
  gemini: {
    run: gemini, prefix: 'GEMINI', url: 'https://generativelanguage.googleapis.com/v1beta/interactions',
    headers: key => ({ 'x-goog-api-key': key })
  },
  claude: {
    run: claude, prefix: 'ANTHROPIC', url: 'https://api.anthropic.com/v1/messages',
    headers: key => ({ ...bearer(key), 'anthropic-version': '2026-10-21' })
  },
  openai: {
    run: openai, prefix: 'OPENAI', url: 'https://api.openai.com/v1/responses', headers: bearer
  }
}

export async function main(args, env, request = fetch) {
  const result = reviewChecks(tool.name, scope)
  if (!args.length) return { mode: 'offline', tool: tool.name, args: scope, result }
  const [flag, provider] = args
  if (flag !== '--live' || args.length !== 2 || !Object.hasOwn(providers, provider)) {
    throw Error('Usage: node examples/providers/review.mjs [--live gemini|claude|openai]')
  }
  const { run, url, headers, prefix } = providers[provider]
  const key = env[prefix + '_API_KEY']
  const model = env[prefix + '_MODEL']
  if (typeof key !== 'string' || !/^[!-~]+$/.test(key) || typeof model !== 'string' || !model.trim()) {
    throw Error('Set ' + prefix + '_API_KEY and ' + prefix + '_MODEL for paid access')
  }
  const signal = AbortSignal.timeout(90_000)
  let requests = 0
  const answer = await run(async payload => {
    if (++requests > 2) throw Error('Request limit reached')
    const response = await request(url, {
      method: 'POST', redirect: 'error', signal,
      headers: { 'Content-Type': 'application/json', ...headers(key) },
      body: JSON.stringify({ model, ...payload })
    })
    if (!response.ok) {
      await response.body?.cancel()
      throw Error('Provider HTTP ' + response.status + '. Check API key, model support and quota.')
    }
    const chunks = []
    let bytes = 0
    for await (const chunk of response.body) {
      bytes += chunk.byteLength
      if (bytes > 512 * 1024) throw Error('Response too large')
      chunks.push(chunk)
    }
    return parse(Buffer.concat(chunks).toString())
  })
  if (!isDeepStrictEqual(parse(answer), result)) throw Error('Answer differs from local evidence')
  return { mode: 'live', provider, model, requests, tool: tool.name, result }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    console.log(JSON.stringify(await main(process.argv.slice(2), process.env), null, 2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
