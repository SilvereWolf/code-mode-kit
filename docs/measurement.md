# Measure one change at a time

Before optimizing, define the answer an independent reviewer expects for each input. Include failures, source references and unknowns. Run the current route and the candidate on the same revision, permissions, model, input and data snapshot. Use a sanitized recording when real calls would expose data or repeat side effects.

## Try the comparator

```sh
node bin/compare.mjs templates/pairs.json
```

The [example](../templates/pairs.json) is entirely synthetic. The comparator evaluates recorded measurements. It runs neither a model nor the measured workflow. A matching result proves only agreement with the supplied reference.

1. Save a private working copy in `.local/` (ignored by this repository). Use a unique case ID for each matched trial.
2. Enter independently reviewed `expected` evidence. Normalize order and remove nonsemantic fields such as wall-clock timestamps unless they establish freshness. Keep the same format in `direct.evidence` and `candidate.evidence`. Arrays are order sensitive.
3. Record the same subset of metrics on each side for every pair. Use nonnegative integers. Omit unmeasured fields throughout. Never substitute zero for an unknown.
4. Run the comparison. Change one candidate's missing-check list to an empty list and run again. That case should fail even when the candidate is faster.

| Field | What to measure |
| --- | --- |
| elapsedMs | End-to-end wall time in milliseconds |
| calls | Underlying tool requests, including retries |
| modelTurns | Model turns in the trace, separately from transport requests |
| resultBytes | Serialized result bytes entering model context, using the same encoding |
| totalTokens | Provider-reported total tokens across all requests, including generation |
| costMicros | Actual cost in millionths of a single declared currency |

The tool compares exact evidence and reports totals across pairs. A positive reduction indicates the candidate used less. A negative value indicates an increase. A zero baseline yields null. Exit 0 means matching evidence, 1 a mismatch, 2 invalid input. No threshold or automatic promotion is implied.

Test normal, empty, failed, partially denied, truncated, stale and contradictory records. Run multiple trials in alternating order and record model versions, cache conditions and sample size. Inspect slow cases separately. Verify authorization logs for all reads before accepting any performance improvement. Discard any path that broadens access, conceals failures or omits required evidence.
