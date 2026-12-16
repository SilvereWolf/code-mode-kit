# Review GitHub Actions evidence

Use this example when a model needs to explain failed jobs on a specific commit. Run the program once, give the model the returned JSON, then open a referenced run only if a finding needs investigation. The program itself uses no model, dynamically generated code, packages or credentials in offline mode.

## Try it offline

From the repository root with Node.js 22 or newer, run the following.

```sh
node examples/github/review.mjs
node --test examples/github/review.test.mjs
```

The [synthetic fixture](./fixture.json) contains two completed workflow runs with three jobs. The output shows that **Integration tests failed on attempt 2**. The report still has complete coverage because all expected records were retrieved. This distinction matters when interpreting the exit code.

| Exit | Meaning |
| --- | --- |
| 0 | All returned runs and jobs were accounted for, including failures. |
| 1 | At least one piece of evidence is missing, invalid, unfinished or outside the limits. Check `issues`. |
| 2 | Invalid arguments or a local setup error. |

## Read a real commit

Use an authenticated GitHub CLI with access to the selected repository on GitHub.com. The API requires Actions read permission for private repositories. Pass a full 40-character commit SHA that is the workflow run's head SHA. Replace both sample values.

```sh
node examples/github/review.mjs --repo OWNER/REPO --sha 0123456789abcdef0123456789abcdef01234567
```

The program invokes `gh api` using explicit GET requests. It first [lists runs by SHA](https://docs.github.com/en/rest/actions/workflow-runs#list-workflow-runs-for-a-repository), then [lists jobs for each recorded attempt](https://docs.github.com/en/rest/actions/workflow-jobs#list-jobs-for-a-workflow-run-attempt). It checks repository, SHA, run ID and attempt before keeping conclusions. It returns counts, non-successful job names and links to the observed attempts. It never requests logs, reviews or write operations. Treat names from the repository as untrusted text and check what you may share before sending output to any provider.

This small example caps a review at five runs, twenty jobs per run, six calls and two concurrent reads. Each CLI call has a 15-second timeout and a 2 MB output limit. A partial page, missing run attempt, empty list or stale SHA yields incomplete evidence. If a valid run has missing or inconsistent job data, its conclusion and link remain visible. Both `jobCount` and `exceptions` are `null` to distinguish unknown jobs from an observed empty set of exceptions. A new run or rerun can start after the initial list request. Repeat the check when the commit or run state changes.

Coverage describes the records observed at that point. It says nothing about which workflows were required, whether a skipped job was acceptable, what happened inside a step, whether a reviewer approved the commit or whether the branch is ready to merge. Never use the exit code as a release gate.

## Adapt the pattern

Keep the data source and the evidence rules separate. The exported `review` function takes `readRuns(repo, sha, limit)` and `readJobs(id, attempt, limit)` as dependencies. A new host can supply these through tightly scoped read-only connectors. Each connector should enforce its own permissions.

By default, each job must carry the same `run_attempt` as its workflow run. GitHub’s [attempt-specific response example](https://docs.github.com/en/rest/actions/workflow-jobs#list-jobs-for-a-workflow-run-attempt) omits this field on jobs. The live adapter sets `attemptScoped: true` because its URL explicitly selects the recorded attempt. Use that option only if the connector guarantees this scope. Any explicit attempt mismatch or null value still triggers incomplete coverage.

The included command runs ordinary trusted Node.js code and provides no sandbox for model-generated programs.

The `metrics` fields measure attempted calls, bytes of successfully parsed and compactly serialized input JSON, and bytes of compact evidence JSON before the metrics themselves. They exclude transport, prompts, model output and failed requests' response bodies. Use them to compare payload sizes only.

A useful follow-up prompt is “Explain the observed failures, cite the matching run and attempt, and flag anything that still needs verification. If coverage is incomplete, report the gap first.”
