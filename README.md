# prefix-safe-json

[![npm version](https://img.shields.io/npm/v/prefix-safe-json.svg)](https://www.npmjs.com/package/prefix-safe-json)
[![PyPI version](https://img.shields.io/pypi/v/prefix-safe-json-langchain.svg)](https://pypi.org/project/prefix-safe-json-langchain/)
[![CI](https://github.com/canblmz1/prefix-safe-json/actions/workflows/ci.yml/badge.svg)](https://github.com/canblmz1/prefix-safe-json/actions/workflows/ci.yml)
[![License: MIT OR Apache-2.0](https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-blue.svg)](#license)

**Don't run an LLM tool call whose arguments were cut off.**

When a model streams a tool call and the response hits its token limit or the
stream drops, the arguments arrive incomplete. A JSON repair step, or a parse
that happens to succeed, can still hand your code a value that looks usable.
With real LangChain.js and LangGraph.js against a server that cut the stream,
the agent wrote **866 of 2,120 bytes** of a file and replied "Done."

`prefix-safe-json` checks the original argument stream, the provider's
completion signal and your schema before a tool runs. A call reaches your code
only when it is complete; anything it cannot confirm is refused.

![A write_file call cut off by max_tokens is refused; the complete call is allowed](examples/demo.gif)

## Install

```sh
npm install prefix-safe-json            # Node 18+
pip install prefix-safe-json-langchain  # Python 3.10+, LangChain / LangGraph
```

## Quick start

### LangChain.js / LangGraph.js

Works with `ChatOpenAI` (Chat Completions and Responses, streaming or not) and
`createReactAgent` / `ToolNode`:

```javascript
import { ChatOpenAI } from "@langchain/openai";
import { createReactAgent } from "@langchain/langgraph/prebuilt";
import { guardChatOpenAI } from "prefix-safe-json/langchain";

const guard = guardChatOpenAI();
const llm = new ChatOpenAI({ model: "gpt-4o", streaming: true, configuration: guard.configuration });
const agent = createReactAgent({ llm, tools: guard.guardTools([writeFile]) });
```

Create one guard per agent run. Each tool's Zod, Standard Schema or JSON
Schema is checked automatically. Try the cutoff offline with
`pnpm run example:langchain-cutoff`.

### Python (LangChain v1 / LangGraph)

```python
from langchain.agents import create_agent
from psj_langchain import CutoffGuardMiddleware

agent = create_agent(model=llm, tools=[write_file], middleware=[CutoffGuardMiddleware()])
```

Cut-off calls are moved to `invalid_tool_calls` before any tool runs. For
`create_react_agent` hooks and the middleware extra, see the
[Python package](python/README.md).

### Vercel AI SDK (`streamText`)

The lock stops the SDK from running `write_file` itself; the guard checks each
streamed call against the same schema and hands out a one-shot decision. A
call the guard does not hand out never runs.

```javascript
import { writeFile } from "node:fs/promises";
import { streamText } from "ai";
import { z } from "zod";
import {
  createAiSdkExecutionGuard,
  createAiSdkExecutionLock,
} from "prefix-safe-json";
import { fromStandardSchema } from "prefix-safe-json/standard-schema";

const writeFileSchema = z.object({ path: z.string(), content: z.string() }).strict();

const tools = createAiSdkExecutionLock({
  write_file: {
    description: "Write a UTF-8 text file",
    inputSchema: writeFileSchema,
  },
});

const guard = createAiSdkExecutionGuard({
  validators: { write_file: fromStandardSchema(writeFileSchema) },
});

const result = streamText({ model, prompt, tools });
for await (const part of result.fullStream) {
  guard.push(part);
}

const { decisions, diagnostics } = guard.finish();
for (const decision of decisions) {
  const authority = guard.takeDecision(decision.internalId);
  if (authority) {
    const input = writeFileSchema.parse(authority.value);
    await writeFile(input.path, input.content);
  } else {
    console.warn(`skipped ${decision.name}: ${decision.action} (${decision.reason})`);
  }
}
if (decisions.length === 0 && diagnostics.length > 0) {
  console.warn("no tool call was executed:", diagnostics);
}
```

Want to keep the SDK's own `execute` callbacks? Use the experimental
[`psj-ai-sdk` companion](packages/ai-sdk/README.md).

### Other providers

Adapters for OpenAI (Chat Completions, Responses, legacy `function_call`),
Anthropic, Gemini, OpenRouter and OpenAI-compatible endpoints are included; see
[provider adapters](docs/GUIDE.md#provider-adapters) and the runnable
[examples](examples/README.md).

## Do you need it?

| Your situation | What to do |
| --- | --- |
| Your agent streams tool calls and runs tools with side effects | Add the guard and compare a harmless tool with and without it |
| Your SDK already refuses the cutoff you care about | Test that native behavior first; this package may add nothing |
| Your framework runs tools before you see the raw stream | Find a pre-execution hook first; checking afterwards cannot undo an effect |
| You want partial JSON for a streaming UI | Use a partial-JSON parser; this package refuses incomplete values on purpose |

It does not provide authorization, sandboxing, approval flows or
prompt-injection defense. An `execute` decision only means the arguments were
complete; your application still owns permissions and the side effect.

This failure has been reproduced in several agent runtimes; see
[real-world failures](docs/REAL_WORLD_FAILURES.md).

## Documentation

- [Guide](docs/GUIDE.md): every integration path, decisions, validation, compatibility and release verification
- [LangGraph runs tool calls that max_tokens cut off: how to stop it](docs/articles/langgraph-truncated-tool-calls.md)
- [Integrate into your project](docs/TRY_IN_YOUR_PROJECT.md)
- [Execution gate and decision reasons](docs/EXECUTION_GATE.md)
- [Compatibility matrix](docs/COMPATIBILITY.md)
- [Changelog](CHANGELOG.md)

## Contributing

Issues labeled
[good first issue](https://github.com/canblmz1/prefix-safe-json/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)
name the files to change and the command that must pass. Tests, fixtures,
docs and fixes need no prior discussion; see [CONTRIBUTING.md](CONTRIBUTING.md).

Thanks to everyone who has contributed:
[@daocuong11](https://github.com/daocuong11),
[@maoji-y](https://github.com/maoji-y),
[@murtapiah1980-ops](https://github.com/murtapiah1980-ops),
[@ningsiyuan1024](https://github.com/ningsiyuan1024) and
[@sundaysebasidian-byte](https://github.com/sundaysebasidian-byte).

## License

Licensed under either of:

- MIT License ([LICENSE-MIT](LICENSE-MIT))
- Apache License, Version 2.0 ([LICENSE-APACHE](LICENSE-APACHE))

at your option.
