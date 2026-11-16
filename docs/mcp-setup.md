# MCP Server Setup & Permission Boundaries

This repository configures three Model Context Protocol (MCP) servers in [`.mcp.json`](../.mcp.json) to support read-only repository, GitHub, and SQLite inspection.

## Configured Servers

| Server | Package / Image | Read-Only / Scope Controls | Live Verification Status |
| --- | --- | --- | --- |
| `filesystem` | `@modelcontextprotocol/server-filesystem` (`npx -y @modelcontextprotocol/server-filesystem .`) | Scoped to `.` (repository root). Only read/list/search tools are granted to `planner` in `.claude/agents/planner.md`. | **unverified** (configured in `.mcp.json`; not invoked in a live Claude Code MCP session here) |
| `github` | `ghcr.io/github/github-mcp-server` (Docker `stdio`) | `--read-only`, `GITHUB_READ_ONLY=1`, `--toolsets=repos,issues,pull_requests,users`, token via `${GITHUB_TOKEN}` env expansion. | **unverified** (requires Docker and a valid `GITHUB_TOKEN`) |
| `sqlite` | `mcp-server-sqlite-npx` (`npx -y mcp-server-sqlite-npx ./data/issues.db`; Node port of the official SQLite reference server) | The server itself exposes write tools, so read-only is enforced by Claude Code: `.claude/settings.json` denies `mcp__sqlite__write_query`, `mcp__sqlite__create_table` and `mcp__sqlite__append_insight`, and agents are only granted `read_query`, `list_tables` and `describe_table`. | **unverified** (package confirmed on npm; not invoked in a live Claude Code MCP session here) |

## Security Rules

- **No Secrets in Files:** `.mcp.json` references `${GITHUB_TOKEN}` via environment variable expansion. Never place personal access tokens in `.mcp.json`, prompts, or source files.
- **Seed Data Before Using SQLite MCP:** Run `npm run seed` to create and populate `./data/issues.db` before starting the `sqlite` MCP server.
- **Tool Allowlist Enforcement:** `scripts/workflow/tool-guard.ts` verifies requested tool names against `.claude/agents/*.md` and `.mcp.json` so hallucinated tools (such as `github_delete_repo`) are rejected.
