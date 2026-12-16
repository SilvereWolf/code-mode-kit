# OpenAI Responses API example

Find failed and missing CI checks in a synthetic data set. A hosted JavaScript program reads two lists and joins them by name. One required check failed (`lint`) and another has no record (`ui`). This distinction matters when reporting incomplete evidence.

## Try it offline

From the repository root with Node.js 22 or newer, run

```sh
node examples/openai/review.mjs
node --test examples/openai/review.test.mjs
```

The first command prints the fixture and expected answer. The tests simulate API responses, including a program that pauses twice. Both commands stay offline, even if credentials are present.

## Optional paid run

Choose a [model](https://developers.openai.com/api/docs/models) whose current documentation lists Programmatic Tool Calling support. Set `OPENAI_MODEL` to that model ID and supply `OPENAI_API_KEY` through your shell or secret manager. Keep the key out of source control. The CLI ignores local .env files unless you load them separately.

```sh
node examples/openai/review.mjs --live
```

This sends the fixed prompt, tool schemas, synthetic records and replayed responses to OpenAI. API charges may apply. It never reads a real repository. The command reports requests, fixture reads and the validated result. It exits unsuccessfully if the model skips a read, refuses, deviates from the exact output contract or exceeds the budget.

## What to inspect

1. In [review.mjs](review.mjs), each function has an explicit input and output schema. Only a hosted program may call it.
2. OpenAI runs generated code. The local process checks the caller, function name, arguments and call ID before returning each fixture. It never evaluates model-generated source.
3. With `store: false`, the application resends the full sequence including fingerprints and reasoning items. Every tool output preserves the original `caller`. A program result can arrive before the final assistant message. Both must match the independent test answer.
4. The example allows one program, two reads and five API requests. Each request specifies a 2,048 output-token ceiling and a 512 KiB response limit. The entire run has a 90-second client timeout. These limits do not guarantee a particular cost.

For production, implement scoped, authorized reads and replace the fixture answer with independent checks against real evidence. Keep sensitive data inside your own boundary when required. Filtering inside a hosted runtime still transfers the original tool results to the provider.

See OpenAI's [Programmatic Tool Calling guide](https://developers.openai.com/api/docs/guides/tools-programmatic-tool-calling) for the Responses API contract and [data controls](https://developers.openai.com/api/docs/guides/your-data) for retention policies.
