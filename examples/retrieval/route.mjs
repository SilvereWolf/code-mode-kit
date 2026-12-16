// Fixed, synthetic data. Each row represents one line in the same project revision.
const scope = 'reminders@r2'
const source = new Map([
  ['schedule', { path: 'src/timer.js#L1', text: 'function schedule(delay = 60) { return delay }' }],
  ['remind', { path: 'src/timer.js#L2', text: 'function remind() { return schedule() }' }],
  ['snooze', { path: 'src/timer.js#L3', text: 'function snooze() { return schedule(300) }' }]
])
const notes = new Map([
  ['schedule', { path: 'changes.md#L4', text: 'We raised the default delay to 60 seconds to reduce duplicate reminders.' }]
])
const index = {
  scope, complete: true,
  calls: [{ from: 'remind', to: 'schedule' }, { from: 'snooze', to: 'schedule' }]
}

function graphCallers(graph, target) {
  if (!graph) return { gap: 'Missing graph.' }
  if (graph.scope !== scope) {
    return { gap: typeof graph.scope === 'string' && graph.scope.startsWith('reminders@')
      ? 'Stale or mismatched graph revision.' : 'Graph outside project scope.' }
  }
  if (graph.complete !== true || !Array.isArray(graph.calls) || graph.calls.length > 6 ||
      graph.calls.some(edge => typeof edge?.from !== 'string' || typeof edge.to !== 'string')) {
    return { gap: 'Incomplete, oversized or malformed graph.' }
  }
  const names = graph.calls.filter(edge => edge.to === target).map(edge => edge.from)
  if (!names.length) return { gap: 'No matching graph edges.' }
  if (new Set(names).size !== names.length) return { gap: 'Duplicate graph edges.' }
  return { names }
}

// The host supplies access separately. Neither the question nor a record can expand it.
export function retrieve(question, access = {}, graph = index) {
  const reads = []
  const gaps = []
  const result = (route, rows, complete = false) => {
    if (rows.length > 3) gaps.push('Evidence limit reached.')
    const evidence = rows.slice(0, 3).map(row => ({ source: scope + '/' + row.path, text: row.text }))
    const coverage = complete && rows.length <= 3 ? 'complete' : 'incomplete'
    return { scope, question: route === 'stop' ? undefined : question, route, coverage, reads, evidence, gaps }
  }
  if (access?.scope !== scope || access.source !== true) {
    gaps.push('Source access required for this project and revision.')
    return result('stop', [])
  }
  if (typeof question !== 'string' || !question.trim() || question.length > 512) {
    gaps.push('Expected a nonempty question up to 512 characters.')
    return result('stop', [])
  }

  // Only a full match can close the question without further review.
  const definition = /^where is ([a-z_]\w*) defined\??$/i.exec(question.trim())
  const callers = /^what calls ([a-z_]\w*)\??$/i.exec(question.trim())
  if (callers) {
    const target = callers[1]
    // This fixture contains only direct calls after "return". Real code needs a language-aware index.
    const callsTarget = row => row.text.includes('return ' + target + '(')
    if (access.graph === true) {
      reads.push('graph')
      const { names, gap } = graphCallers(graph, target)
      if (names) {
        reads.push('source')
        const rows = names.map(name => source.get(name))
        if (rows.every(row => row && callsTarget(row))) return result('graph', rows, true)
      }
      gaps.push(gap ?? 'Graph links disagree with the source.')
    }
    if (access.scan !== true) {
      gaps.push('Local scan outside approved scope.')
      return result('stop', [])
    }
    if (!reads.includes('source')) reads.push('source')
    const hits = [...source.values()].filter(callsTarget)
    gaps.push(hits.length ? 'Text matches can miss indirect calls.' : 'No matching call sites in the sample.')
    return result('scan', hits)
  }

  reads.push('source')
  if (definition) {
    const row = source.get(definition[1])
    if (!row) gaps.push('No matching definition in this revision.')
    return result('direct', row ? [row] : [], Boolean(row))
  }

  const terms = [...new Set(question.match(/[a-z_]\w*/gi))]
  const matches = terms.map(term => source.get(term)).filter(Boolean)
  if (access.notes === true) {
    reads.push('notes')
    matches.push(...terms.map(term => notes.get(term)).filter(Boolean))
  } else {
    gaps.push('Change notes outside approved scope.')
  }
  gaps.push(matches.length ? 'Review the full question against the cited evidence.' : 'No matching evidence.')
  return result('packet', matches)
}
