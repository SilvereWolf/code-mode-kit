# Pilot guide

## Define a contract before writing code

Pick one question. Specify who may read which resources, what identifies the input revision, what counts as a complete answer, and which details the user needs to verify it. Use a sanitized fixture first.

Example for a build check, using fictional data:

```json
{
  "scope": {"project": "demo", "revision": "fixture-v1"},
  "coverage": "incomplete",
  "facts": [{"check": "lint", "state": "failed", "source": "fixture://ci/11"}],
  "gaps": ["UI check unavailable"],
  "metrics": {"reads": 2, "inputBytes": 850, "evidenceBytes": 190}
}
```

Return an explicit gap when identity, page completeness, schema, freshness or source access cannot be verified. For sensitive records, keep a short reference in the result and resolve it only within the authorized environment.

## Test the retrieval decision

Pair an exact question such as “Where is schedule defined?” with “Where is schedule defined and why was it changed?” The first can finish with a verified location. The second needs evidence for the reason or an explicit gap. Keep the original question with the evidence until every part is accounted for.

For “What calls schedule?”, try a current graph, a stale graph and no graph. Record which sources were checked and which supported the answer. A text search may miss indirect calls. Repeat with search permission removed and confirm the fallback stops. Treat any new index, model or external service as a separate project decision.

## Integrate one stage

1. Identify the existing call site, tool registration, permission checks, retry logic, result parser and tests. Preserve the current entry point.
2. Implement a read-only adapter for just the stage. Validate the resource owner and identifiers on the host. Put limits and credentials there. Use narrowly scoped typed reads. Do not pass an arbitrary URL, database query or shell command from generated code to a privileged host.
3. Return a deterministic compact projection. Retain source IDs for every material claim. Keep raw records out of model context and telemetry. If the planning varies by request, let a supported isolated runtime compose the same adapters.
4. Make the optimized path opt-in initially. Use sanitized replay data to compare it with the direct route. Avoid doubling live operations. If a fresh read fails, show the gap. A stale cached result needs its own timestamp and label.
5. Test a valid result, an actual failure, empty results, access denial, a changed revision, missing pages, budget exhaustion and instruction-like text in a tool response. Verify that writes and out-of-scope reads never execute.

## Decide whether to retain it

Run both versions against the same examples and compare facts, links, missing-data behavior, elapsed time, token counters, provider costs, retries and external request count. Declare the baseline, model, date and sample size. Reject a faster answer that loses a required fact or invents success. Keep the simpler route on a tie.

To roll back, disable the pilot route and re-run the original checks. Removing the skill alone cannot undo application edits. Promote repeated, stable programs to reviewed functions with regression tests.
