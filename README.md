# Code Mode Kit

Use the same read-only workflow with Codex, Claude Code and Gemini CLI. The skill helps an agent decide when to batch tool calls, use a tested function or write a program in a restricted runtime. The installer adds instructions and a pilot guide. It grants no permissions and makes no API calls.

| Goal | Start here |
| --- | --- |
| Make the skill available in every project on this computer | [Install once](#install-once) |
| Share a version with your team or a project template | [Install in one project](#install-in-one-project) |
| Use ChatGPT, Claude or Gemini in a browser | [Copy the instructions](docs/chat-instructions.md) or [set up a chat project](docs/providers.md#chatgpt-claude-and-gemini-apps) |
| Connect an application to all three model providers | [Shared function example](examples/providers/README.md) and [adoption guide](docs/adoption.md) |
| Upload the skill to Claude | [code-mode.zip](packages/code-mode.zip) · [Upload instructions](docs/providers.md#chatgpt-claude-and-gemini-apps) |
| Find the first eight project pilots | [Pilot guide and pull requests](docs/pilots.md) |
| Assess quality, time and cost | [Measure a pilot](docs/measurement.md) |
| Understand MCP, tool discovery and permissions | [Architecture and sources](docs/architecture.md) |

## Try it in two minutes

Use Node.js 22 or later. If you already have this checkout, start in its root and skip cloning. The tests and demo work offline without package installation or credentials.

```sh
git clone https://github.com/SilvereWolf/code-mode-kit.git
cd code-mode-kit
node --test
node examples/providers/review.mjs
```

Look for a failed `lint` check and a missing `ui` check. All three [API adapters](examples/providers/README.md) use the same local comparison. This demo runs the comparison alone. The tests exercise each adapter with simulated responses.

## Install once

Preview, install and verify the skill for current and future projects on one computer.

```sh
node bin/adopt.mjs --user --provider all
node bin/adopt.mjs --user --provider all --apply
node bin/adopt.mjs --user --provider all --check
```

Expect **two Current messages**. Codex and Gemini CLI share `~/.agents/skills/code-mode/`. Claude Code uses `~/.claude/skills/code-mode/`. For a single client, replace `all` with `codex` (default), `gemini` or `claude`. Changes to the shared path affect both clients.

Check discovery in the target project. Start with `$code-mode` in Codex or `/code-mode` in Claude Code. In Gemini CLI, use `/skills reload` and `/skills list`, then ask for the code-mode skill. [Provider setup](docs/providers.md) covers workspace trust, account settings and scope differences.

> Inspect this project read-only. Find one stage where large results or repeated tool calls cost time. Cite the call site and tests. Compare simpler options, recommend a pilot and explain how to measure it. Leave all files unchanged.

## Install in one project

For a project-specific installation, use an existing project root or an empty directory for a new project. Replace the sample path.

```sh
project="../my-project"
node bin/adopt.mjs --target "$project" --provider all
node bin/adopt.mjs --target "$project" --provider all --apply
node bin/adopt.mjs --target "$project" --provider all --check
```

Review `.agents/skills/code-mode/` and `.claude/skills/code-mode/`, including their hidden checksum receipts, before committing through your normal review process. Choose one scope where possible to avoid conflicting versions.

The installer leaves application code, existing instructions, dependencies and other skills untouched. The [skill](.agents/skills/code-mode/SKILL.md) reads the target project's `CODE_MODE.md` when present. To document a pilot, record the allowed reads, evidence, tests and rollback there. An optional [instructions fragment](templates/AGENTS.fragment.md) is available for manual integration.

## Maintain the installation

Review changes to the kit before updating copies. From a clean checkout, use `git pull --ff-only` or switch to a reviewed commit. Match the scope and provider from the original install. Substitute `--target "../my-project"` for `--user` for a project copy.

| Command | Effect |
| --- | --- |
| `node bin/adopt.mjs --user --provider all` | Preview only |
| `node bin/adopt.mjs --user --provider all --check` | Exit 0 for current, 1 for missing or outdated, 2 for a conflict or error |
| `node bin/adopt.mjs --user --provider all --apply --update` | Install or update unchanged managed copies |
| `node bin/adopt.mjs --user --provider all --remove` | Remove unchanged managed copies and leave application changes alone |

If a copy is unmanaged, locally edited or linked, the installer stops. Compare your changes manually and preserve any custom work before deciding how to reconcile it. Use trusted, reviewed checkouts and avoid concurrent edits during installation.

## Explore the examples

- [Gemini, Claude and OpenAI](examples/providers/README.md) exposes one reviewed function through three provider APIs. The application validates every call and compares the answer to the evidence.
- [Cover Band Studio](examples/cover-band-studio/README.md) checks a song catalog offline and separates repeated metadata from conflicting IDs.
- [GitHub Actions](examples/github/README.md) collects failures for a commit. It uses synthetic data by default and supports optional live, read-only checks via the GitHub CLI.
- [OpenAI Responses API](examples/openai/README.md) demonstrates a hosted model-written program with two narrowly scoped fixture tools. The default command previews the input and expected output offline.
- [Evidence comparison](docs/measurement.md) checks both routes against an independently reviewed answer before reporting changes in cost, time, calls or tokens. The supplied numbers are fictional.

Live provider runs require explicit opt-in and separate API credentials. Charges may apply. Application integration is a separate step from installing the skill.
