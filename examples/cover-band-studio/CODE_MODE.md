# Code Mode for Cover Band Studio

Use this optional, offline program to review the published tab index before changing search or importing another batch of catalog entries. Node.js 22+ is sufficient. There are no package installs, provider credentials, audio reads, database operations, external calls or changes to the site.

## Start with the fictional fixture

```sh
node --test tests/code-mode-catalog.test.mjs
node scripts/catalog-digest.mjs
```

The five sample rows include one repeated ID, two alternate entries and one additional artist sharing a title. No row should be deleted automatically.

## Check the local catalog

From the project checkout, run the following command against the authorized, locally bundled public song metadata.

```sh
node scripts/catalog-digest.mjs --index dist/scores/online-tab-index.json
```

The input is a JSON array of `[id, title, artist]` records. The script mirrors the search normalization in `dist/online-song-search.js` and checks ID shapes against the file routes in `server/catalog-worker.js`. Revisit these rules if the source formats or providers change. Limit the input to one regular file of up to 8 MiB and 100,000 rows. Keep this CLI under operator control. A hosted tool should use a fixed approved catalog path and reject arbitrary paths.

In Codex, try this prompt. In other clients, invoke the local Code Mode skill or provide these instructions directly.

> $code-mode Review the local catalog digest. Report coverage and the source hash. Separate invalid metadata and conflicting IDs from alternate versions or artists. Use row indexes for examples. Do not fetch, edit, merge or delete entries.

## Interpret the results

The report includes the SHA-256 of the input, counts and up to five examples per finding. Indexes are zero-based. A pair refers to the first accepted entry and a later occurrence.

| Finding | Interpretation |
| --- | --- |
| invalidMetadata | Malformed tuple, invalid text, or title or artist missing after normalization |
| unsupportedId | File ID outside the worker's supported route patterns |
| repeatedId | Same ID and normalized title and artist |
| conflictingId | Same ID with different normalized metadata |
| alternateEntry | Another ID for an existing normalized title and artist, potentially a distinct arrangement |
| ambiguousTitle | An additional artist for a normalized title, so a title alone may be ambiguous |

Each row contributes to at most one finding. Invalid rows are excluded from grouping. A conflict retains the first accepted ID. Counts describe occurrences, not the number of unique affected songs. The checker cannot determine playability, recording identity, copyright, provider availability or whether different arrangements should be combined.

Exit 0 means the supplied metadata was accounted for. Exit 1 flags invalid, conflicting or unsupported rows. Exit 2 flags invalid arguments or unreadable, malformed, empty or oversized input. Existing online search, audio and rehearsal tests remain separate. Skip this step to return to the original workflow.
