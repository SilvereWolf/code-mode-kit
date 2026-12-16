# Code Mode Kit

A reusable Codex skill for deciding when to let code coordinate tools, plus two working examples and an evidence comparison tool. Start with one repetitive, read-only task. Keep the existing route until the new one earns its place.

**The skill guides Codex. Your application still needs an implementation.** Installing the skill adds instructions and a pilot guide. It grants no permissions, starts no services and makes no API calls. The examples demonstrate two different ways to implement the pattern.

| Goal | Start here |
| --- | --- |
| Make this available in every Codex project on this machine | [Install once](#install-once) |
| Keep it local to a team repository or project template | [Install in one project](#install-in-one-project) |
| Add the pattern to a running application | [Adoption walkthrough](docs/adoption.md) |
| Decide whether it actually helps | [Measure a pilot](docs/measurement.md) |
| Understand MCP, tool search, permissions and providers | [Architecture and sources](docs/architecture.md) |

## Try it in two minutes

Use Node.js 22 or later. No package install, API key or GitHub login is needed for the offline commands once you have the files. If you already have this checkout, start in its root and skip cloning.

```sh
git clone https://github.com/SilvereWolf/code-mode-kit.git
cd code-mode-kit
node --test
node examples/github/review.mjs
```

Look for **Integration tests** under the first run's exceptions. The sample deliberately contains a failed job. Coverage is complete because all the evidence arrived. That makes this a useful check against accidentally treating a successful script exit as permission to release.

## Install once

For a personal setup across current and future projects on one computer, preview the destination, install, then verify.

```sh
node bin/adopt.mjs --user
node bin/adopt.mjs --user --apply
node bin/adopt.mjs --user --check
```

Expect `Current` on the last line. This copies the [skill](.agents/skills/code-mode/SKILL.md) into `~/.agents/skills/code-mode`. Repeat on each computer where you use Codex. Open a project in Codex and explicitly invoke the skill for the first assessment.

> $code-mode Inspect this project read-only. Find one stage where large intermediate results or repeated tool calls cost us time. Cite the call site and tests. Compare direct calls, batching, a fixed function and a hosted program. Recommend one option and a way to measure it. Do not edit anything.

Codex may also select this skill when relevant. Explicit invocation is the easiest way to verify discovery. The kit itself already contains the skill in Codex's repository location.

## Install in one project

Choose this option when you want the skill versioned with a repository. Use an existing project root or a newly created empty project directory. Replace the sample path.

```sh
project="../my-project"
node bin/adopt.mjs --target "$project"
node bin/adopt.mjs --target "$project" --apply
node bin/adopt.mjs --target "$project" --check
```

Review the new `.agents/skills/code-mode/` directory, including its hidden checksum receipt, before committing it through the project's normal review process. The installer leaves application code, dependencies, other skills and `AGENTS.md` untouched. An optional [instructions fragment](templates/AGENTS.fragment.md) is available for manual integration.

Use one scope where possible. If you use both, Codex may show two entries with the same name. The installer copies files and never links projects to a moving branch.

## Maintain the installation

Review incoming changes to this kit before updating copies. From a clean checkout, use `git pull --ff-only` or switch to a reviewed commit. Then choose the needed command below. Substitute `--target "../my-project"` for `--user` for a project copy.

| Command | Effect |
| --- | --- |
| `node bin/adopt.mjs --user` | Preview only |
| `node bin/adopt.mjs --user --check` | Exit 0 for current, 1 for missing or outdated, 2 for a conflict or error |
| `node bin/adopt.mjs --user --apply --update` | Install or update an unchanged managed copy |
| `node bin/adopt.mjs --user --remove` | Remove an unchanged managed copy, leaving application changes alone |

If a copy is unmanaged, locally edited or linked, the installer stops. Compare your changes manually and preserve any custom work before deciding how to reconcile it. The checksum detects local changes. Use trusted, reviewed checkouts and avoid concurrent edits during installation.

## Explore the examples

- [GitHub Actions](examples/github/README.md) runs a fixed, reviewed program. It uses synthetic data by default and supports optional live, read-only checks via the GitHub CLI.
- [OpenAI Responses API](examples/openai/README.md) demonstrates a hosted model-written program with two narrowly scoped fixture tools. The default command previews the input and expected output offline. Only the explicit live option uses a compatible model and potentially billable API requests.
- [Evidence comparison](docs/measurement.md) checks both routes against an independently reviewed answer before reporting changes in cost, time, calls or tokens. The supplied numbers are fictional.

No automatic merging, publishing, live provider calls, deployments or background jobs are configured. This is a starting point for evaluating individual workflows.
