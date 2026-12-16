# Choose how to retrieve evidence

Run this from the kit root with Node.js 22 or later. All inputs are fictional and live in memory. The example uses no credentials, network, model, embeddings or project files.

```sh
node examples/retrieval/demo.mjs
node --test examples/retrieval/route.test.mjs
```

[The demo](demo.mjs) prints five JSON results for the same project revision. Compare the last two. The graph is stale in both, but the host allowed a local scan only in the fourth case.

| Question or condition | Route | What you can conclude |
| --- | --- | --- |
| Where is schedule defined? | `direct` | Line 1 names the definition. One source is enough. |
| What calls schedule? | `graph` | Two recorded callers match the current source lines. |
| Where is schedule defined and why was it changed? | `packet` | The definition and change note are ready for review. The second clause still needs an answer. |
| Stale graph, local scan allowed | `scan` | Two lines match. Text search can miss indirect calls, so coverage stays incomplete. |
| Stale graph, no scan permission | `stop` | There is no approved fallback. No source lines are returned. |

## Adapt it to a project

1. Choose one question and the smallest approved source that could answer it. A short document may fit directly. Use an existing index for relationships, and combine a few cited excerpts for questions that need an explanation.
2. Keep the host in charge of permissions. [The router](route.mjs) requires a matching `scope` and explicit `source` access. It checks `graph`, `notes` and `scan` separately. In a real adapter, enforce identity and scope at each read. A prompt or a retrieved record cannot grant access. Check permission again before sharing data with a provider.
3. Preserve the full question. The example recognizes just two complete English question patterns and matches symbol names exactly, including case. Everything else gets an evidence packet for review. If the input is invalid, permission is missing or a fallback is unavailable, the router stops.
4. Check `reads` for the distinct fixture sources consulted, `route` for the method used, `evidence` for revision and line references, and `gaps` for limitations. The router caps input at 512 UTF-16 code units, the graph at six edges and output at three cited records. Only exact lookups verified within this fixture can have complete coverage.
5. Replay the [test cases](route.test.mjs) with sanitized examples from your project. Compare required facts, missing evidence, sources accessed, time and bytes against the original route. Disable the new path if it drops a clause, widens access or misstates coverage.

The graph is a small table of direct calls with a completeness flag supplied by the fixture. The text matcher understands only the sample's `return name(` pattern. Use your project's verified index and language tools for real code. The demo illustrates source selection and fallback. It makes no claim about retrieval quality or cost savings on a real corpus.
