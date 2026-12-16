# How Code Mode fits

An agent can discover operations through MCP, a native function registry or an API description. The host can expose only the relevant tools for the current stage. Programmatic tool calling lets a model write a short program that combines them. These choices are independent.

```mermaid
flowchart TD
    Q[Question] --> R{What does the stage need?}
    R -->|One lookup| D[Direct tool]
    R -->|Independent reads| B[Batch]
    R -->|Fixed logic| F[Reviewed function]
    R -->|Variable chains| P[Isolated program]
    D --> H[Host checks each request]
    B --> H
    F --> H
    P --> H
    H --> S[Scoped read adapters]
    S --> V[Validate scope and coverage]
    V --> E[Evidence with sources and gaps]
    E --> J[Interpretation and review]
```

## Three different savings

- **Discovery** loads relevant operations on demand. Cloudflare's two-tool gateway uses search and execute to avoid putting an entire API specification in the initial prompt. This is one possible design.
- **Orchestration** keeps loops and dependent calls in a program. Batching ordinary reads may already eliminate many model turns. External calls still happen, and hosted execution may still require several API requests.
- **Projection** keeps selected fields, errors and citations while omitting redundant raw payloads. Filtering at the original service can be faster and more private than filtering after retrieval.

## Trust boundaries

Treat generated code and source records as untrusted. A prompt is guidance. The host enforces authorization, budget, identity and input shape before doing work. Expose functions limited to a resource, never an unrestricted request primitive with credentials. Keep secrets outside sandbox bindings, program output and logs. Verify output against the original records before acting on it.

Keep writes separate from read-only programs. For future write support, require permission for each operation and concrete target, explicit review when relevant, idempotency, audit and recovery. Avoid retries that repeat side effects.

A hosted runtime may receive raw tool outputs even when the language model sees only the summary. If records must remain local, aggregate them inside the trusted service and return only permitted summaries. A locally run Node script is ordinary trusted code. It is unsafe to use it as an unrestricted evaluator of generated source.

## Primary references

- [Codex skill discovery](https://developers.openai.com/codex/skills/) covers repository and user scopes.
- [MCP tools specification](https://modelcontextprotocol.io/specification/latest/server/tools) describes listing, schemas and invocation.
- [Cloudflare's two-tool design](https://blog.cloudflare.com/code-mode-mcp/) explains initial context savings. [Runtime and connectors](https://developers.cloudflare.com/agents/tools/codemode/how-it-works/) describes isolation and approval boundaries.
- [OpenAI programmatic tool calling](https://developers.openai.com/api/docs/guides/tools-programmatic-tool-calling) documents eligible tools, program items and API continuation.
- [Anthropic's MCP execution article](https://www.anthropic.com/engineering/code-execution-with-mcp) explains intermediate data flow. [Provider-specific restrictions](https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling) vary.
- [Goose Code Mode](https://goose-docs.ai/docs/guides/managing-tools/code-mode/) describes agent-side integration.
- [Video that prompted this kit](https://www.youtube.com/shorts/aEw4FgP8XZU). Use the provider documentation for implementation details.
