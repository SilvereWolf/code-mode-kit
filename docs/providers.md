# Use Code Mode with Codex, Claude and Gemini

Choose how you work. The local installer adds the skill to coding tools. A chat project can use the same instructions. An application calls its own tools through an authorized adapter. Each option has a different verification step.

## Coding tools

From the kit root, use Node.js 22 or later. These commands preview, install and check both personal directories for all three clients. They require no API keys or package downloads.

```sh
node bin/adopt.mjs --user --provider all
node bin/adopt.mjs --user --provider all --apply
node bin/adopt.mjs --user --provider all --check
```

For a single project or a team template, replace `--user` with `--target "../my-project"` in those commands. The target directory must already exist. For a shared project, review both skill folders and their checksum receipts in version control. The kit's own source is protected against self-installation.

| Client | Provider flag | Project path | Verify in the client |
| --- | --- | --- | --- |
| [Codex](https://developers.openai.com/codex/skills/) | `--provider codex` (default) | `.agents/skills/code-mode/` | Invoke `$code-mode` with the question below |
| [Gemini CLI](https://geminicli.com/docs/cli/using-agent-skills/) | `--provider gemini` | `.agents/skills/code-mode/` | In a trusted project, run `/skills reload` and `/skills list`. Ask Gemini to use the code-mode skill |
| [Claude Code](https://code.claude.com/docs/en/skills) | `--provider claude` | `.claude/skills/code-mode/` | Type `/code-mode` followed by the question |

> Read this project without editing it. Which one task would benefit most from a bounded program? Cite the existing call site, identify a simpler alternative and name the evidence needed to prove an improvement.

A personal install uses those same paths relative to your home directory. **Two Current messages for three clients are expected.** Gemini CLI recognizes the shared Codex path. Installing, updating or removing either shared provider affects both. Use one scope when practical. Claude Code can prefer a personal copy over a project copy, Gemini CLI gives the workspace priority and Codex can show both.

The installer checks the selected destinations before changes and rejects local edits, unmanaged copies, same-name Gemini skills in `.gemini/skills` or conflicting Claude commands. For updates, review the new kit revision and use `--apply --update`. To remove an unchanged installation, use `--remove` with the original scope and provider. The installer does not change host settings, workspace trust, credentials or application logic. A successful `--check` verifies file content only. Confirm discovery in the clients you use.

## ChatGPT, Claude and Gemini apps

The installer operates locally. It cannot change account settings or make private files available to a web session. Use only material authorized for that service. The [skill body](../.agents/skills/code-mode/SKILL.md) begins at the Code Mode heading, after the YAML metadata. The [pilot guide](../.agents/skills/code-mode/references/pilot.md) supplies the referenced checklist.

- **[ChatGPT](https://help.openai.com/en/articles/10169521)** — Open a Project and add the skill body to Project instructions. Add the pilot guide as project context. If your workspace already exposes Code Mode through Skills, select it directly.
- **[Claude](https://support.claude.com/en/articles/12512180-use-skills-in-claude)** — Where custom skills are enabled, upload a ZIP containing the single top-level `code-mode/` folder via Plugins or Customize → Skills. Make the archive from the canonical folder below. Review which files will be shared.
- **[Gemini](https://support.google.com/gemini/answer/15146780?hl=en)** — In the web app, create a Gem. Paste the skill body into Instructions. Add the pilot guide as Knowledge if supported. Save the Gem and test it in a new chat.

For Claude, download [code-mode.zip](../packages/code-mode.zip) using GitHub’s download button. To rebuild it from the canonical files, run `python3 bin/package_skill.py` from the kit root. Verify the archive with `python3 bin/package_skill.py --check`.

For Claude's optional account upload, the following macOS or Linux commands create a fresh archive with two explicitly named files. Run them from the kit root with `zip` installed. The last line prints its location.

```sh
archive_dir="$(mktemp -d)" &&
  (cd .agents/skills && zip -q "$archive_dir/code-mode.zip" code-mode/SKILL.md code-mode/references/pilot.md) &&
  printf '%s\n' "$archive_dir/code-mode.zip"
```

If project instructions or skill upload are unavailable, paste the skill body and pilot guide directly into a chat. Provide a small sanitized example and ask the assistant which tools it actually used. Check that it distinguishes facts, missing evidence and proposed actions. Instructions alone grant no repository access, sandbox or API entitlement.

## AI inside your application

Start with one trusted function that filters and validates data inside your own application. Give the model a compact result with scope, sources, exceptions and explicit gaps. A stable function can serve every provider. Keep authorization, limits and result validation in the host.

| API | Route to evaluate |
| --- | --- |
| [OpenAI Responses API](https://developers.openai.com/api/docs/guides/tools-programmatic-tool-calling) | Use eligible functions through hosted JavaScript on a compatible model. See the [fixture example](../examples/openai/README.md). |
| [Anthropic Messages API](https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling) | On supported models, eligible custom functions can be called from a hosted program. Anthropic's built-in MCP connector tools are excluded from this route. |
| [Gemini API](https://ai.google.dev/gemini-api/docs/function-calling) | Expose a narrow function implemented by the host. Batch independent reads or use compositional function calling where appropriate. Validate every requested argument before dispatch. |

Recheck model support and data-handling terms for the chosen endpoint before enabling live use. Hosted code can receive intermediate data even when the language model receives only a summary. For private records, filter at the source. Compare equivalent cases with the [measurement guide](measurement.md).
