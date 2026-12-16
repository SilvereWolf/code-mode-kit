# One read-only function for Gemini, Claude and OpenAI

All three providers can ask the same host function a question about a synthetic CI revision. The host checks a fixed list of required jobs against the observed jobs. It returns only the failed and missing names. The model sees the small result. The application rejects a final answer that changes the facts.

This is conventional function calling around a reviewed program. It works without giving any model permission to execute generated code locally. For a model-written program in a supported isolated runtime, see the separate [OpenAI programmatic tool calling example](../openai/README.md).

## Start offline

Run these commands from the kit root with Node.js 22 or later. No dependencies or credentials are required.

```sh
node examples/providers/review.mjs
node --test examples/providers/review.test.mjs
```

The first command runs the real local comparison. Expect `{"failed":["lint"],"missing":["ui"]}` inside the result. The tests use simulated HTTP responses for each provider, including malformed requests and altered final evidence.

## Optional paid API call

Pick one service. Use its own API credentials and a model that supports function calling on the listed endpoint. Set the two corresponding environment variables in your shell or secret manager. Keep secrets out of prompts and Git. The script does not read local environment files or use credentials from chat applications.

| Provider | API key variable | Model ID variable | Run from the kit root |
| --- | --- | --- | --- |
| Google Gemini | `GEMINI_API_KEY` | `GEMINI_MODEL` | `node examples/providers/review.mjs --live gemini` |
| Anthropic Claude | `ANTHROPIC_API_KEY` | `ANTHROPIC_MODEL` | `node examples/providers/review.mjs --live claude` |
| OpenAI | `OPENAI_API_KEY` | `OPENAI_MODEL` | `node examples/providers/review.mjs --live openai` |

Each live run sends the fixed question, tool definition, provider response history and synthetic summary to one selected service. The example allows two requests with a shared 90-second client timeout, 2,048 output tokens per request and 512 KiB per response. No retries or provider fallback occur. These limits do not establish a fixed cost. A live run fails if the model skips the tool, asks for extra access, repeats the call, adds prose to the requested JSON or changes a finding.

## How to adapt it

1. Read [review.mjs](review.mjs). The provider-specific functions send the same tool description, extract one request and replay the tool result using the matching call ID.
2. Keep the comparison in one reviewed host function. If you connect a real data source, authorize the project and revision on the host. Fetch a single bounded snapshot and use it for the response and verification. Keep access tokens and unneeded records local. The repeated computation in this example is safe only because it uses a fixed in-memory fixture.
3. Add source IDs, coverage and explicit gaps to the result when using real data. Treat model output as untrusted. A missing job is different from a failed job. Neither outcome authorizes a merge.
4. Test with sanitized fixtures and compare with the current route before enabling a live integration. This example does not configure ChatGPT, Gemini or Claude desktop applications.

### API contracts

- Google [function calling](https://ai.google.dev/gemini-api/docs/function-calling) and [Interactions API](https://aistudio.google.com/api-reference/interactions-api/create-interaction). This adapter uses the documented v1beta stateless flow and replays the original steps, including thought signatures.
- Anthropic [client tool calls](https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls) and [Messages API](https://platform.claude.com/docs/en/api/messages/create). The adapter preserves assistant blocks and follows with a user tool result. It uses API version 2026-10-21.
- OpenAI [function calling](https://developers.openai.com/api/docs/guides/function-calling). The Responses API adapter uses stateless replay with encrypted reasoning and a function call output.
