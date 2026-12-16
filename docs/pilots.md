# Where the approach helps

The first eight pilots use fixed, reviewable calculations. Each turns a set of records into a small answer that preserves missing evidence. The agent can interpret that answer or follow up on a specific record. A single lookup is usually cheaper to do directly. A changing sequence of dependent calls may warrant a restricted runtime. See the [provider example](../examples/providers/README.md) for a shared function and [the hosted example](../examples/openai/README.md) for a model-written program.

## Ares is the first engineering pilot

The question is “Which Work attempts used the most tokens, which failed and what was checked?” Ares already has the primary evidence. On the pilot branch, select Project.Dev and open **Activity**. **Recent Work** uses at most ten distinct completed Work attempts from the first fifty visible receipts for the selected project. Select a marked row to see its reported tokens. A failed gate, an execution failure and a reviewer sending work back are separate events.

For example, consider two successful attempts with 800 and 1,200 reported tokens and a failed retry without usage. Show two of three reported and one unsuccessful. Withhold the median. If the retry instead reports 900 tokens and all three share a provider and effective model, the median is 900. Comparing unlike objectives cannot establish savings. The display is scoped to the loaded sample, and it cannot approve a release.

The Ares pilot uses its own native models and existing receipt cache. It requires no model request to calculate the summary. To evaluate the workflow, compare the sample with its underlying receipts, switch projects, verify the native gate and record owner review separately. The optional CLI can inspect a specific set of execution IDs for comparison.

## Project map

These links are review surfaces. A draft pull request leaves the default branch unchanged. The site examples do not deploy anything. Access follows each repository's permissions.

| Project | Question answered locally | Where to inspect |
| --- | --- | --- |
| Ares / MMOS | Which loaded Work attempts lack usage, failed or were returned? | Isolated engineering branch in the Ares checkout, see `CODE_MODE.md` |
| Feasibility Auditor | Which ledger entries lack supporting references? | [Review the ledger check](https://github.com/SilvereWolf/idea-friction-feasibility-auditor/pull/4) |
| METIS | Which tools failed during one turn and where is the evidence? | [Review the turn summary](https://github.com/SilvereWolf/METIS-COS/pull/33) |
| Journey | Which pending document records need reconciliation? | [Review the journal prototype](https://github.com/SilvereWolf/journey-engineering-journal/pull/1) |
| WebCraft Agent | What changed between comparable Lighthouse reports? | [Review the comparison](https://github.com/SilvereWolf/webcraft-agent/pull/1) |
| FinBro | How many reconciliation cases are unmatched or ambiguous? | [Review the local Java service pilot](https://github.com/SilvereWolf/FinBro/pull/1) |
| FrontGod | Which typography observations are supported by saved captures? | [Review the reference digest](https://github.com/SilvereWolf/FrontGod/pull/7) |
| Cover Band Studio | Which catalog IDs or metadata deserve review? | [Run the offline example](../examples/cover-band-studio/README.md) |

## Repeat this for a new project

1. Install the [project copy](../README.md#install-in-one-project) in the repository or template. Check both skill directories into version control through normal review. Personal installation is enough for an individual machine.
2. Ask the agent to read the project, find one recurring task and identify the existing authoritative source. Keep a direct path for simple requests.
3. Put the question, allowed reads, source links, limits, test command, failure behavior and rollback in `CODE_MODE.md`. Start with a synthetic case containing a known failure and a missing record.
4. Compare the direct and local approaches on the same inputs. Require identical conclusions, source references and gaps. Measure calls, bytes, provider-reported tokens and elapsed time independently. Follow the [measurement guide](measurement.md).
5. Keep the pilot opt-in through review. Removing the skill removes instructions only. Revert any application integration separately through its normal release process.
