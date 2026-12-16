# Use both skills with Codex, Claude and Gemini

[Adaptive Retrieval](../.agents/skills/adaptive-retrieval/SKILL.md) selects sources. [Code Mode](../.agents/skills/code-mode/SKILL.md) coordinates the work. Use them independently or ask the [paired questions](chat-instructions.md#try-the-pair). Pick the setup that matches where you work.

## Coding tools

From the kit root, use Node.js 22 or later. These commands preview, install and check both skills. No API credentials or package downloads are required.

```sh
node bin/adopt.mjs --user --provider all --skill all
node bin/adopt.mjs --user --provider all --skill all --apply
node bin/adopt.mjs --user --provider all --skill all --check
```

For an existing installation, use `--apply --update` in the second command to refresh managed copies and add missing ones. For one project, replace `--user` with `--target "../my-project"` in all three commands. The target must be an existing directory outside the kit's own skill tree. The installer refuses the kit root itself.

| Client | Provider flag | Project directory | Verify discovery |
| --- | --- | --- | --- |
| [Codex](https://developers.openai.com/codex/skills/) | `--provider codex` (default) | `.agents/skills/` | Try `$adaptive-retrieval` then `$code-mode` |
| [Gemini CLI](https://geminicli.com/docs/cli/using-agent-skills/) | `--provider gemini` | `.agents/skills/` | In a trusted project, run `/skills reload` and `/skills list`. Ask for each skill by name |
| [Claude Code](https://code.claude.com/docs/en/skills) | `--provider claude` | `.claude/skills/` | Try `/adaptive-retrieval` then `/code-mode` |

Expect **four `Current` messages** for both skills across the two directories. For one skill, select `--skill code-mode` (default) or `--skill adaptive-retrieval`. A personal install uses those directories relative to your home. Codex and Gemini CLI share a path, so changes for either affect both. Claude Code can prefer a personal copy over a project copy, Gemini CLI gives the workspace priority and Codex can show both.

The installer checks selected destinations for local edits, unmanaged copies, same-name Gemini skills in `.gemini/skills` and conflicting Claude commands. It copies instructions, a reference guide, metadata and a checksum receipt. A successful `--check` verifies file content only. Confirm discovery in the clients you use. For removal, see [maintenance](../README.md#maintain-the-installation).

## ChatGPT, Claude and Gemini apps

Local installation leaves account settings, permissions and remote sessions untouched. Use only material authorized for each service. Choose the [separate chat instructions](chat-instructions.md) and optionally provide the [retrieval checklist](../.agents/skills/adaptive-retrieval/references/pilot.md) or [execution checklist](../.agents/skills/code-mode/references/pilot.md).

- **[ChatGPT](https://help.openai.com/en/articles/10169521)** — Open a Project and add one or both blocks to Project instructions. Add the relevant checklist as project context. If your workspace already exposes either skill, select it directly.
- **[Claude](https://support.claude.com/en/articles/12512180-use-skills-in-claude)** — Where custom skills are enabled, download [adaptive-retrieval.zip](../packages/adaptive-retrieval.zip) and [code-mode.zip](../packages/code-mode.zip). Review each archive and upload them separately via Plugins or Customize → Skills.
- **[Gemini](https://support.google.com/gemini/answer/15146780?hl=en)** — In the web app, create a Gem. Paste one or both blocks into Instructions. Add the checklist as Knowledge if supported. Save and test the Gem.

Each upload archive contains one skill's `SKILL.md` and `references/pilot.md`. Run `python3 bin/package_skill.py --check` from the kit root to verify both. Maintainers can rebuild them with `python3 bin/package_skill.py`.

If customization is unavailable, paste the instructions directly into a chat. Try the paired questions and confirm the assistant reports only the tools and evidence it actually used.

## AI inside your application

Try the [offline retrieval demo](../examples/retrieval/README.md) and the [shared provider example](../examples/providers/README.md). Start with one trusted function that filters and validates data inside your own application. Give the model a compact result with scope, sources, exceptions and explicit gaps. A stable function can serve every provider. Keep authorization, limits and result validation in the host.

| API | Route to evaluate |
| --- | --- |
| [OpenAI Responses API](https://developers.openai.com/api/docs/guides/tools-programmatic-tool-calling) | Use eligible functions through hosted JavaScript on a compatible model. See the [fixture example](../examples/openai/README.md). |
| [Anthropic Messages API](https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling) | On supported models, eligible custom functions can be called from a hosted program. Anthropic's built-in MCP connector tools are excluded from this route. |
| [Gemini API](https://ai.google.dev/gemini-api/docs/function-calling) | Expose a narrow function implemented by the host. Batch independent reads or use compositional function calling where appropriate. Validate every requested argument before dispatch. |

Recheck model support and data-handling terms for the chosen endpoint before enabling live use. Hosted code can receive intermediate data even when the language model receives only a summary. For private records, filter at the source. Compare equivalent cases with the [measurement guide](measurement.md).
