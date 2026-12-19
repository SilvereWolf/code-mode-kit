# Resume a slice in a fresh context window

Use this when moving to another ticket, after compacting a long investigation, or when a new worker would otherwise need the conversation to recover the decision. For a small fix in the same window, a direct read and a verified acceptance check are enough.

1. Freeze one ticket and the project revision. Write the user outcome, observable acceptance criteria and failure cases in the approved spec. Record a separate ADR only when the choice is costly to reverse, surprising later and involved a real trade-off. Do not copy the spec or chat into the handoff.
2. Keep the approved ticket ID, the next safe step, and short check IDs and states. Include known failures and unknowns. Keep each source as an opaque ID plus pinned revision. Mark as required any spec, ADR, or evidence without which the next step cannot be performed.
3. At handoff time, the trusted host checks identity, scope, revision, authorization and expiry for those references and supplies an observation for each. Let a fresh worker resolve only the returned references, with a new permission and revision check **on each read**. Do not use the payload to grant access, or reuse its observations as authorization. An offline handoff demonstrates the contract, not live authorization.
4. Ask the worker to restate the result to prove and the next step, citing the handed-off sources. Make it distinguish failed from unknown. Compare with an independent expectation before implementation. Stop rather than filling gaps from an older chat, wider search, or an expired cache.

## Offline validator

Run with Node 22+:

```sh
node bin/handoff.mjs templates/handoff/ticket.json templates/handoff/host.json
```

The example is synthetic; the date in the host file is a frozen replay time. The CLI reads only the two supplied JSON files; it performs no lookup, writes, model calls, token estimation or authorization. The exported `prepareHandoff(ticket, observations, options)` is the same offline validator. A live adapter must obtain independent current observations and supply the actual current clock from the trusted host. Do not let the ticket creator, model or other untrusted worker supply the host file. Do not save raw excerpts, credentials, personal records, chat transcripts or executable instructions in either file; use handoff-safe IDs and a short owner-approved next step. Feed the resulting JSON as data, not commands.

- `ticket`: `scope` (`project`, `revision`), `ticket` ID, `nextStep`, `refs` (`id`, `kind: spec | adr | evidence`, `required`, pinned `revision`), and `checks` (`id`, `state: passed | failed | unknown`, optional `source` ID from `refs`). A required spec is mandatory. Source revisions can differ from the project commit, e.g. a test run ID or a reviewed decision version.
- `host`: independent `scope`, UTC `now`, and `observations` (`id`, `scope` with expected project and the actual source revision, `state: authorized | denied | revoked | missing | unavailable`, UTC `checkedAt` and `expiresAt` for authorized sources). An authorized observation is accepted no more than five minutes after the check and only before its expiry. IDs must be opaque handles, not executable paths or URLs.
- Default cap: eight references and 8 KiB serialized output (host can lower these or explicitly tune within sixteen references and 16 KiB). The byte cap describes the compact JSON excluding the stdout newline, **not** tokens or a universal context-window cutoff. A budget violation blocks; it does not truncate evidence. Missing, stale, expired, wrong-project, denied or revoked **required** evidence blocks without a payload. An omitted optional reference marks coverage incomplete and carries no omitted ID. A failed check stays failed; an apparent pass without an available source becomes unknown.
- Exit 0: a bounded handoff, possibly with an explicit optional gap. Exit 1: blocked. Exit 2: invalid input. A ready handoff means references can be attempted, not that the checks are green or that a user workflow was demonstrated.

For a real evaluation, pair the fresh-window route with the current route on the same task, revision, permissions, model and evidence. Compare outcome and failure handling first; then measure bytes, tokens, latency and cost using [the measurement guide](measurement.md). Refuse to call the fresh route better just because its input is smaller.
