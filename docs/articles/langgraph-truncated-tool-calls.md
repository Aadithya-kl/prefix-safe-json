# LangGraph runs tool calls that max_tokens cut off: how to stop it

Your agent writes a file. The model hits its output token limit halfway
through the tool call's arguments. LangGraph still runs the tool, the file is
half written, and the agent replies "Done."

This page shows why that happens, how to check for it yourself, and how
`prefix-safe-json` blocks it in LangChain.js, LangGraph.js and Python.

## What happens

When a model streams a tool call, the arguments arrive as JSON fragments:

```text
{"path":"report.txt","content":"line 01: the quick brown fox...
```

If the response stops early, the fragments can end mid-value. Two common ways
this happens:

- **Token limit.** The provider stops generating and reports
  `finish_reason: "length"` (OpenAI Chat Completions) or
  `stop_reason: "max_tokens"` (Anthropic). The arguments received so far may be
  incomplete JSON, or complete-looking JSON that the model had not finished.
- **Dropped stream.** The connection or a proxy ends the response with no
  finish reason and no `[DONE]`.

LangChain merges the fragments and parses them with a lenient partial-JSON
parser, which closes the open string and object. The result is a valid-looking
tool call:

```json
{ "path": "report.txt", "content": "line 01: ...\nline 17: the quick" }
```

The repaired arguments look like any other call. In the tested streaming
integrations, `ToolNode` runs it without checking how the response ended.

We checked this with `@langchain/openai` 1.6.2 and `@langchain/langgraph`
1.5.1, streaming, against the fake server from
[agent-faultbench](https://github.com/simin-yuan/agent-faultbench), which cuts
the response. The agent was asked to write a 40-line, 2,120-byte file:

| Response | Bytes written | Agent's final reply |
| --- | --- | --- |
| Complete | 2,120 | "Done." |
| Cut by the token limit (`finish_reason: "length"`) | 866 | "Done." |
| Dropped stream (no finish reason) | 866 | "Done." |

The same behavior is tracked upstream in
[langchain-ai/langchainjs#11469](https://github.com/langchain-ai/langchainjs/issues/11469)
and [langchain-ai/langchain#41285](https://github.com/langchain-ai/langchain/issues/41285).

## Check it yourself

Before running a tool call, check how the response ended. With OpenAI Chat
Completions, the final `AIMessage` keeps the provider's finish reason in
`response_metadata.finish_reason`:

- `tool_calls` or `stop`: the model finished.
- `length`: the token limit cut the response, even if the arguments parse.
- missing: completion is unconfirmed; the stream may have been dropped.

Refusing the message's `tool_calls` unless the finish reason is `tool_calls` or
`stop` catches both cut-off cases above. The OpenAI Responses API reports
completion through its response status and events instead, so check those
there.

What this check cannot do is look at the original argument text. By the time
you see `tool_calls`, LangChain has already repaired it, so a response that
claims success but carries unfinished JSON still gets through.

## Block it with prefix-safe-json

[`prefix-safe-json`](https://github.com/canblmz1/prefix-safe-json) refuses a
tool call it can't confirm is complete, and the tool never runs.

- **JavaScript** checks the raw HTTP/SSE stream, the provider's completion
  signal and, when the tool has one, its schema. Unfinished JSON is refused
  even if the provider reports success.
- **Python** checks the completion metadata on each `AIMessage` before any tool
  runs.

### LangChain.js / LangGraph.js

```sh
npm install prefix-safe-json @langchain/openai @langchain/langgraph
```

```javascript
import { ChatOpenAI } from "@langchain/openai";
import { createReactAgent } from "@langchain/langgraph/prebuilt";
import { guardChatOpenAI } from "prefix-safe-json/langchain";

// writeFile is your existing LangChain tool.
const guard = guardChatOpenAI();
const llm = new ChatOpenAI({ model: "gpt-4o", streaming: true, configuration: guard.configuration });
const agent = createReactAgent({ llm, tools: guard.guardTools([writeFile]) });
```

`guard.configuration` gives `ChatOpenAI` a `fetch` that reads the raw SSE bytes
as they stream. `guard.guardTools()` wraps each tool so it runs only for a call
the guard confirmed. Create one guard per agent run. It works with Chat
Completions and the Responses API, streaming or not.

With the guard, the same three runs write 2,120 bytes for the complete response
and nothing for both cut responses.

To see the guard's decisions without an API key, a Node-only simulation of the
same three responses is included in the repository:

```sh
pnpm install && pnpm build && pnpm run example:langchain-cutoff
```

### Python (LangChain v1 / LangGraph)

```sh
pip install "prefix-safe-json-langchain[middleware]"
```

```python
from langchain.agents import create_agent
from psj_langchain import CutoffGuardMiddleware

# llm is your chat model, write_file your existing tool.
agent = create_agent(model=llm, tools=[write_file], middleware=[CutoffGuardMiddleware()])
```

A call whose completion isn't confirmed is moved to `invalid_tool_calls` with
an error explaining why, and no tool runs. Whether the model then sees that
error or the run retries is up to your agent loop. For `create_react_agent`,
use `post_model_cutoff_guard`; see the
[Python package README](../../python/README.md).

## Limits

- The guards trust a completion signal that says the response finished. The
  JavaScript guard still refuses unfinished JSON in that case, but if the
  arguments are complete and valid, a false success signal can't be detected.
  The Python guard checks only the metadata.
- It refuses incomplete calls. It does not retry them or raise your token
  limit; that is up to your agent loop.
- It is not a sandbox and does not decide whether a complete call is allowed.
  It only makes sure the call you run is one the model finished.

For the Vercel AI SDK and the raw OpenAI, Anthropic and Gemini SDKs, see the
[README](../../README.md).
