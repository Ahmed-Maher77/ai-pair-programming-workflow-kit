# MCP live check

Run on 2026-11-16 after the kit folder was trusted and the three project servers were approved in an interactive Claude Code session.

| Server | Status (`claude mcp list`) | Live call | Result |
| --- | --- | --- | --- |
| `filesystem` | Connected | `list_directory` on `src/issues` | Listed the 5 issue module files |
| `github` | Connected | `list_issues` (open) on the private repo | Returned issue #1, "Sort issues by priority" |
| `sqlite` | Connected | `read_query`: status counts | closed 3, in_progress 2, open 4 (matches the UI tabs) |
| `sqlite` (write) | — | `write_query` | Not available to the agent: `.claude/settings.json` denies it, so read-only is enforced by configuration, not by the prompt |

Files:
- `mcp-list.txt`: server health from `claude mcp list`.
- `mcp-live-check.stream.jsonl`: raw transcript of the headless run (`claude -p`, Sonnet), allowed only the three read tools.
- `mcp-live-check.stderr.txt`: exit code.

The GitHub token was passed through the `GITHUB_TOKEN` environment variable for that shell only and is not stored in any file.
