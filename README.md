# Code Mode Kit

Two complementary skills for Codex, Claude Code and Gemini CLI. Use either on its own or combine them for a larger task.

- **[Adaptive Retrieval](.agents/skills/adaptive-retrieval/SKILL.md)** chooses the smallest set of authorized sources that can answer every part of a question.
- **[Code Mode](.agents/skills/code-mode/SKILL.md)** decides how to process that evidence, from a direct lookup to a tested function or a bounded program.

The local installer copies instructions, a pilot guide and client metadata for each selected skill. It grants no permissions, builds no index, makes no API calls and leaves application logic unchanged.

| Goal | Start here |
| --- | --- |
| Make both skills available in every project on this computer | [Install once](#install-once) |
| Share a version with your team or a project template | [Install in one project](#install-in-one-project) |
| Use ChatGPT, Claude or Gemini in a browser | [Copy the instructions](docs/chat-instructions.md) or [set up a chat project](docs/providers.md#chatgpt-claude-and-gemini-apps) |
| Connect an application to all three model providers | [Shared function example](examples/providers/README.md) and [adoption guide](docs/adoption.md) |
| Upload each skill to Claude | [adaptive-retrieval.zip](packages/adaptive-retrieval.zip) · [code-mode.zip](packages/code-mode.zip) · [Upload instructions](docs/providers.md#chatgpt-claude-and-gemini-apps) |
| Find the first eight project pilots | [Pilot guide and pull requests](docs/pilots.md) |
| Continue one ticket in a fresh context window | [Bounded handoff](docs/fresh-context.md) |
| Assess quality, time and cost | [Measure a pilot](docs/measurement.md) |
| Understand MCP, tool discovery and permissions | [Architecture and sources](docs/architecture.md) |

## Try it in two minutes

Use Node.js 22 or later. If you already have this checkout, start in its root and skip cloning. The tests and demos work offline without package installation or credentials.

```sh
git clone https://github.com/SilvereWolf/code-mode-kit.git
cd code-mode-kit
node --test
node examples/retrieval/demo.mjs
node examples/providers/review.mjs
```

The [retrieval demo](examples/retrieval/README.md) shows why a stale graph leads to a partial scan when allowed and a stop when access is missing. The [provider demo](examples/providers/README.md) runs one local comparison. Look for a failed `lint` check and a missing `ui` check. The tests exercise each provider adapter with simulated responses.

## Install once

For a fresh personal install across current and future projects on one computer, preview, install and verify. If you already have Code Mode, [upgrade both skills](#maintain-the-installation).

```sh
node bin/adopt.mjs --user --provider all --skill all
node bin/adopt.mjs --user --provider all --skill all --apply
node bin/adopt.mjs --user --provider all --skill all --check
```

Expect **four `Current` messages**. Each skill occupies two folders. Codex and Gemini CLI share `~/.agents/skills/` and Claude Code uses `~/.claude/skills/`. To install selectively, choose `--skill code-mode` (default) or `--skill adaptive-retrieval` and `--provider codex` (default), `gemini` or `claude`.

Try these two requests in order. See [provider setup](docs/providers.md) for client invocation and discovery checks.

1. **Adaptive Retrieval** — Where is this project's release check defined, who calls it and why was it changed? Cite the revision and flag any missing rationale. Read only.
2. **Code Mode** — Using those sources, compare observed and required checks for that revision. Keep failures and missing evidence separate. Show source IDs and leave the project unchanged.

## Install in one project

For a project-specific installation, use an existing project root or an empty directory for a new project. Replace the sample path.

```sh
project="../my-project"
node bin/adopt.mjs --target "$project" --provider all --skill all
node bin/adopt.mjs --target "$project" --provider all --skill all --apply
node bin/adopt.mjs --target "$project" --provider all --skill all --check
```

Review both skill folders under `.agents/skills/` and `.claude/skills/`, including their hidden checksum receipts, before committing through your normal review process. Choose one scope where possible to avoid conflicting versions.

The installer leaves application code, existing instructions, dependencies and other skills untouched. Both skills read the target project's `CODE_MODE.md` when present. To document a pilot, record the allowed reads, evidence, tests and rollback there. An optional [instructions fragment](templates/AGENTS.fragment.md) is available for manual integration.

## Maintain the installation

To upgrade from Code Mode alone, review the new kit revision. In a clean checkout, use `git pull --ff-only` or switch to the reviewed commit. These commands refresh existing managed copies and add the missing skill. To update a project copy, substitute `--target "../my-project"` for `--user`. Keep your original provider selection unless adding more clients.

```sh
node bin/adopt.mjs --user --provider all --skill all
node bin/adopt.mjs --user --provider all --skill all --apply --update
node bin/adopt.mjs --user --provider all --skill all --check
```

A check exits 0 for current, 1 for missing or outdated, and 2 for a conflict or error. If a copy is unmanaged, locally edited or linked, the installer stops. Preserve custom work and resolve conflicts manually. Avoid concurrent edits.

To remove both unchanged personal installations, run `node bin/adopt.mjs --user --provider all --skill all --remove`. To keep Code Mode, use `--skill adaptive-retrieval` instead. Removing instructions leaves application changes intact.

## Explore the examples

- [Gemini, Claude and OpenAI](examples/providers/README.md) exposes one reviewed function through three provider APIs. The application validates every call and compares the answer to the evidence.
- [Cover Band Studio](examples/cover-band-studio/README.md) checks a song catalog offline and separates repeated metadata from conflicting IDs.
- [GitHub Actions](examples/github/README.md) collects failures for a commit. It uses synthetic data by default and supports optional live, read-only checks via the GitHub CLI.
- [OpenAI Responses API](examples/openai/README.md) demonstrates a hosted model-written program with two narrowly scoped fixture tools. The default command previews the input and expected output offline.
- [Evidence comparison](docs/measurement.md) checks both routes against an independently reviewed answer before reporting changes in cost, time, calls or tokens. The supplied numbers are fictional.

Live provider runs require explicit opt-in and separate API credentials. Charges may apply. Application integration is a separate step from installing the skill.
