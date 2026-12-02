# Tool Catalog

This catalog lists the tools I have designed or configured for LLM agents in my repositories. For each tool it records the contract (inputs, outputs, and errors) and the safeguards that run around it. A reusable design checklist is at the end.

| Repository | Tools | Framework |
|---|---|---|
| [AI-Price-Lookup-Agent](https://github.com/Ahmed-Maher77/AI-Price-Lookup-Agent) | `get_product_price`, `apply_discount` | LangChain `@tool`, hand-written agent loop |
| [agentic-tweet-generator-reflector](https://github.com/Ahmed-Maher77/agentic-tweet-generator-reflector__langgraph-evals-guardrails) | `search_web` | LangChain `@tool` + Pydantic `args_schema`, LangGraph |
| ai-pair-programming-workflow-kit (this repo) | Per-agent tool allowlists, three MCP servers, `tool-guard` | Claude Code subagents, MCP |

## 1. AI-Price-Lookup-Agent

A shopping assistant that must not do arithmetic itself. The system prompt tells the model to get prices and discounts only through tools.

### `get_product_price`

| | |
|---|---|
| Purpose | Look up the original price of a product |
| Input | `product_name: str` (case-insensitive) |
| Output | `float`, or `None` when the product is unknown |
| Errors | None raised; "not found" is the `None` result |

### `apply_discount`

| | |
|---|---|
| Purpose | Apply a tier discount to a price |
| Input | `product_price: float`, `dicount_tier: str` (`bronze` 10%, `silver` 15%, `gold` 20%) |
| Output | Final price as `float`; the original price when the tier is unknown |
| Errors | None raised |

**Agent loop safeguards:** a capped loop (`MAX_ITERATIONS = 8`, returns `None` when exceeded); tool calls dispatched through a name-to-tool map; each result sent back as a `ToolMessage` with the matching `tool_call_id`; traced with LangSmith (`@traceable`).

**Known gaps (left as-is in that repo):**
- The parameter is spelled `dicount_tier`. The model sees this name in the schema, so a typo in a tool parameter is a typo in the API.
- An unknown tool name raises `KeyError` from `tool_map[...]` instead of returning an error the model can recover from.
- `apply_discount` returns the original price for an unknown tier, so the model cannot tell "no discount" from "invalid tier". A structured result (`{price, applied_tier, warning}`) would make that explicit.

## 2. agentic-tweet-generator-reflector: `search_web`

| | |
|---|---|
| Purpose | Fetch live facts the writer agent can cite |
| Input schema | `WebSearchInput { query: str }`, 2–300 characters (Pydantic) |
| Output | Formatted text: numbered results, each with title, snippet and source URL, plus the engine used |
| Backends | Tavily first; DuckDuckGo fallback if Tavily has no key, fails, or returns nothing |
| Errors | Any failure becomes the observation `"Search tool unavailable: … Proceed with internal knowledge."`, so the graph continues instead of crashing |

**Safeguards, in the order they run** (`app/guardrails/tools.py`):
1. **Allowlist:** `validate_tool_name` accepts only `search_web` / `web_search`.
2. **Argument validation:** accepts `query`, `q`, or `search_query`; rejects empty or over-long queries and known prompt-injection phrases; strips control characters; then validates against `WebSearchInput`.
3. **Result sanitisation:** `sanitize_search_results` neutralises injection patterns found in snippets and truncates long snippets, because web content is untrusted input to the model.
4. **Search can be switched off** in config; tools are only bound when search is active.

Tests: `tests/test_tools.py`, `tests/test_tool_guardrails.py`.

## 3. This repository: agent tool permissions

| Agent | Allowed tools | Why |
|---|---|---|
| `planner` | `Read`, `Grep`, `Glob`, read-only filesystem MCP, GitHub MCP (`get_issue`, `list_issues`, `get_pull_request`), SQLite MCP (`read_query`, `list_tables`, `describe_table`) | Planning needs context, never writes |
| `developer` | `Read`, `Edit`, `Write`, `Grep`, `Glob`, `Bash` | The only agent that changes files |
| `reviewer` | `Read`, `Grep`, `Glob`, `Bash` | Can run tests; cannot edit what it reviews |

MCP servers (`.mcp.json`): `filesystem` (repo root), `github` (HTTP, `X-MCP-Readonly: true`, toolsets limited to repos, issues and pull requests; token read from `GITHUB_TOKEN`), `sqlite` (`./data/issues.db`).

`npm run workflow:tool-guard -- <tool>` builds the inventory from agent frontmatter and `.mcp.json` and rejects any tool name that is not in it (exit code `1`, with the list of valid tools). Evidence: [`evidence/05-invalid-tool-rejected.txt`](./evidence/05-invalid-tool-rejected.txt).

## Tool design checklist

Distilled from the three projects above:

1. **One job per tool.** `get_product_price` and `apply_discount` are separate so each result can be checked.
2. **Name and parameters are the API.** The model reads them. Spell them correctly and describe units and allowed values.
3. **Validate arguments with a schema before running anything.** Reject or clean, never guess.
4. **Return errors the model can act on.** A short message ("not found", "unavailable, continue without search") is better than an exception that ends the run.
5. **Make ambiguous outcomes explicit.** Do not encode "invalid input" and "no effect" as the same return value.
6. **Treat tool output as untrusted.** Sanitise anything fetched from outside before it goes back into the prompt.
7. **Allowlist tools per agent, least privilege.** Read-only agents get read-only tools; writes go through one agent.
8. **Bound the loop.** Cap iterations and tool calls; return a clear failure when the cap is hit.
9. **Have a fallback for external services.** Primary and secondary provider, with the engine used recorded in the output.
10. **Test the guardrails, not only the happy path:** unknown tool names, empty and oversized arguments, injection strings, and provider failure.
