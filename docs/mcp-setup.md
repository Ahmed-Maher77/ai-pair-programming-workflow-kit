# MCP Server Setup & Permission Boundaries

This repository configures three Model Context Protocol (MCP) servers in [`.mcp.json`](../.mcp.json) to support read-only repository, GitHub, and SQLite inspection.

## Configured Servers

| Server | Package / Image | Read-Only / Scope Controls | Live Verification Status |
| --- | --- | --- | --- |
| `filesystem` | `@modelcontextprotocol/server-filesystem` (`npx -y @modelcontextprotocol/server-filesystem .`) | Scoped to `.` (repository root). Only read/list/search tools are granted to `planner` in `.claude/agents/planner.md`. | **verified live** — `list_directory` on `src/issues` ([evidence](./evidence/mcp/README.md)) |
| `github` | GitHub's hosted MCP server (`https://api.githubcopilot.com/mcp/`, HTTP) | `X-MCP-Readonly: true` and `X-MCP-Toolsets: repos,issues,pull_requests` headers; token via `Authorization: Bearer ${GITHUB_TOKEN}` env expansion. No Docker needed. | **verified live** — `list_issues` read issue #1 from the private repo ([evidence](./evidence/mcp/README.md)) |
| `sqlite` | `mcp-server-sqlite-npx` (`npx -y mcp-server-sqlite-npx ./data/issues.db`; Node port of the official SQLite reference server) | The server itself exposes write tools, so read-only is enforced by Claude Code: `.claude/settings.json` denies `mcp__sqlite__write_query`, `mcp__sqlite__create_table` and `mcp__sqlite__append_insight`, and agents are only granted `read_query`, `list_tables` and `describe_table`. | **verified live** — `read_query` returned status counts; `write_query` is hidden by the deny rule ([evidence](./evidence/mcp/README.md)) |

## Security Rules

- **No Secrets in Files:** `.mcp.json` references `${GITHUB_TOKEN}` via environment variable expansion. Never place personal access tokens in `.mcp.json`, prompts, or source files.
- **Seed Data Before Using SQLite MCP:** Run `npm run seed` to create and populate `./data/issues.db` before starting the `sqlite` MCP server.
- **Tool Allowlist Enforcement:** `scripts/workflow/tool-guard.ts` verifies requested tool names against `.claude/agents/*.md` and `.mcp.json` so hallucinated tools (such as `github_delete_repo`) are rejected.

## Approving the servers (one-time, manual)

Claude Code does not start project-scoped servers from `.mcp.json` until a human approves them. This is deliberate and should not be automated.

1. Seed the database: `npm run seed`.
2. Export a read-only token: `export GITHUB_TOKEN="$(gh auth token)"`.
3. Run `claude` in this folder, accept the workspace trust dialog, and approve `filesystem`, `github` and `sqlite` when prompted.
4. Check them: `claude mcp list` should show all three as connected.
5. Try one call each: list `src/` (filesystem), read this repo's details (github), `SELECT status, COUNT(*) FROM issues GROUP BY status` (sqlite).
