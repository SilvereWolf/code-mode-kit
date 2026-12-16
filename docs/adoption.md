# From one project to a reusable workflow

## For a new project

1. Decide how Codex should discover the skill. A personal installation covers work on this machine. A repository copy travels with the project. For a team template, install once into the template and include the checksum receipt in source control. [Installation commands](../README.md#install-once).
2. Write down the first decision a user needs. For example, “Which required checks lack current evidence?” Identify the evidence, its owner and how fresh it must be.
3. Build the ordinary read path using a narrow interface. Think in terms of functions such as `listRequiredChecks(project, revision)` and `listResults(project, revision)`. Keep credentials and permission checks in the host. Return typed data and stable source IDs.
4. Implement a small deterministic comparison. When every user needs the same answer, keep that function. If users ask many different questions about the same sources, consider letting a hosted program compose those reads.
5. Add fixtures and contract tests before connecting live services. A failing check, a missing check and a denied request should give three distinguishable outcomes.

A starting prompt for Codex:

> $code-mode Design the first read-only report for this application. Identify the deterministic operations and judgment calls. Give me the smallest implementation and its tests. Keep all examples offline and do not add a provider unless a variable workflow requires it.

## For an existing project

Start at a slow or unreliable user action. Trace the entry point, model requests, downstream calls, data volume and existing tests. Check whether an upstream filter or a single query already solves the problem. Keep the best ordinary implementation as the baseline.

| Example | Useful first stage | Keep outside the stage |
| --- | --- | --- |
| Release review | Collect jobs for one commit and attempt. Retain failures and missing evidence. | Deciding whether required gates passed and approving a release |
| Feasibility analysis | Normalize currencies, dates and units. Compute scenarios and attach source IDs. | Interpreting market quality or treating estimates as facts |
| Document reconciliation | Group pending outputs by project and hash. Retain every task link and reason. | Claiming a complete inventory from a bounded pending list or writing remote files |
| Website quality | Compare layout, accessibility and build reports across viewports. | Judging creative quality and publishing changes |
| Financial reporting | Aggregate authorized records locally, reconcile reversals and flag mismatches. | Transmitting raw transactions or initiating account actions |

### Worked example: release evidence

The direct route typically lists runs, fetches jobs and asks the model to interpret each response. The [fixed GitHub program](../examples/github/review.mjs) performs the retrieval and projection in one trusted process. Run it from this kit, independent of the target project's language.

```sh
node examples/github/review.mjs
```

For a real repository with Actions, an authorized local GitHub CLI can read a checked-out revision. Set the two variables to the same project. This reads the checkout's commit, so uncommitted changes are outside the report.

```sh
project="../my-project"
repo="OWNER/REPOSITORY"
sha="$(git -C "$project" rev-parse --verify HEAD)" &&
  node examples/github/review.mjs --repo "$repo" --sha "$sha"
```

Check the exact run, attempt and revision. A workflow run may target a merge revision that differs from your local commit. Missing results require investigation. Collect required check names separately from a trusted source. A green step can still contain a conditional skip. Read the actual rules before describing human review.

### Implement a pilot in the application

Ask Codex for an assessment first. After reviewing it, scope the implementation to a single stage. Example:

> $code-mode Implement the proposed read-only stage behind an opt-in switch that defaults off. Keep the existing route and compare both against the same sanitized inputs. Authorize every read, bound the call count and time, and return source IDs and explicit gaps. Test partial pages, denied access, stale revisions and a valid failure. Run the existing tests. Show the diff, measured results and rollback. Do not merge or deploy.

Use the project's existing configuration mechanism. A switch such as `useCompactEvidence` is illustrative. This kit does not recognize it or change the project's configuration.

- For fixed logic, port the example's read → validate → project flow to the existing language. Keep calls to the model outside the loop.
- For variable logic, adapt the [hosted example](../examples/openai/README.md). Replace its synthetic reads and expected answer with authorized project reads and independent result checks. Keep the hosted program away from open-ended network, database and shell tools.
- For a provider-neutral interface, keep the same input and evidence contracts across adapters. Select a route only after checking actual capabilities. An MCP endpoint alone does not supply an isolated runtime.

### Rollout and rollback

Use fixtures first, then a small authorized sample. Compare [evidence and cost](measurement.md). Keep the new path opt-in until evaluation succeeds. Revert to the original path on a regression and surface missing data. If a call is denied, preserve the denial on every route.

To discontinue the pilot, disable the application switch, run the original tests and remove the implementation in a reviewed change if needed. Removing a Codex skill changes discovery only.
