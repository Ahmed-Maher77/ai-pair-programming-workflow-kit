# AI Pair Programming Workflow Kit — Issue Tracker API

[![ADLC PR Gate](https://github.com/Ahmed-Maher77/ai-pair-programming-workflow-kit/actions/workflows/adlc-pr-gate.yml/badge.svg?event=pull_request)](https://github.com/Ahmed-Maher77/ai-pair-programming-workflow-kit/actions/workflows/adlc-pr-gate.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

A small, layered **Issue Tracker REST API** built with TypeScript, Express 4, and Node.js 24's built-in `node:sqlite` module. It serves as the demonstration repository for the AI Pair Programming Workflow Kit: project context files, specialized subagents, MCP tools, fail-closed quality gates, and ADLC governance with architecture compliance checks.

## Screenshots

The Angular UI running against the seeded API (`npm run seed`, `npm run dev`, `npm run dev:ui`).

Issue list with status tabs, priority filter and search:

![Issue list](docs/screenshots/issues-list.png)

Issue details panel for updating status and priority:

![Issue details](docs/screenshots/issue-details.png)

## Prerequisites

- **Node.js** 24+ (uses built-in `node:sqlite`)
- **npm**

## Setup

```bash
npm install
cp .env.example .env
```

Environment variables (see `.env.example`):
- `PORT` — HTTP port (default: `3000`)
- `DATABASE_PATH` — SQLite database file path (default: `./data/issues.db`)
- `GITHUB_TOKEN` — Read-only GitHub token for the GitHub MCP server. Export it in your shell (for example `export GITHUB_TOKEN="$(gh auth token)"`); never write it to a file.

## Running the API

```bash
# Development server (auto-reloads on file changes)
npm run dev

# Seed sample issues into DATABASE_PATH
npm run seed

# Production build & start
npm run build
npm start

# Angular UI dev server (proxies /api -> http://localhost:3000)
npm run dev:ui
```

Open [http://localhost:4200](http://localhost:4200) while both `npm run dev` and `npm run dev:ui` are running. See [`docs/ui.md`](./docs/ui.md) for the UI architecture (including why the Express backend was retained instead of NestJS), summary count rules, and manual E2E smoke flow.

## Testing & Typechecking

```bash
# Typecheck without emitting files
npm run typecheck

# Run all unit, API, workflow, and Angular UI tests
npm test

# Run Angular UI tests only
npm run test:ui
```

## API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/issues` | Create a new issue |
| `GET` | `/issues` | List issues (supports optional `?search=`, `?status=`, `?priority=` filters and `?sort=priority`) ordered by `createdAt` desc by default; `sort=priority` orders high, medium, low (newest first within each priority) |
| `GET` | `/issues/summary` | Get full-dataset issue counts (`{ total, open, closed }`; `total` includes `in_progress`, ignores filters) |
| `GET` | `/issues/:id` | Get a single issue by ID |
| `PATCH` | `/issues/:id` | Partially update an issue |
| `DELETE` | `/issues/:id` | Delete an issue |

Errors return JSON in the format:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Description of the error."
  }
}
```

## AI Tool Configuration

- [`AGENTS.md`](./AGENTS.md) — Tool-neutral shared engineering standards
- [`CLAUDE.md`](./CLAUDE.md) — Claude Code project context, commands, guardrails, and agent routing
- [`.claude/agents/`](./.claude/agents) — Specialized subagents (`planner`, `developer`, `reviewer`)
- [`.claude/skills/`](./.claude/skills) — Reusable skills (`feature-planning`, `implementation`, `code-review`)
- [`.claude/commands/`](./.claude/commands) — Workflow commands (`/implement-feature`, `/review-changes`)
- [`.claude/settings.json`](./.claude/settings.json) — Allowed and denied bash permissions
- [`.mcp.json`](./.mcp.json) — Filesystem, GitHub (`${GITHUB_TOKEN}`), and read-only SQLite MCP configuration
- [`.cursor/rules/project-guidelines.mdc`](./.cursor/rules/project-guidelines.mdc) — Cursor project rules
- [`.github/copilot-instructions.md`](./.github/copilot-instructions.md) & [`.github/prompts/`](./.github/prompts) — GitHub Copilot repository instructions and lightweight prompts

## Workflow Scripts & Reliability Gates

```bash
# Validate a handoff JSON against its JSON Schema (plan | report | review)
npm run workflow:validate -- plan .ai-workflow/checkpoints/issue-filtering.plan.json

# Save, inspect, or resume a workflow checkpoint
npm run workflow:checkpoint -- save issue-filtering planning
npm run workflow:checkpoint -- show issue-filtering
npm run workflow:checkpoint -- resume issue-filtering

# Evaluate fail-closed quality & review gates (runs npm test with bounded timeout)
npm run workflow:gate -- issue-filtering

# Verify a tool name against .claude/agents/*.md + .mcp.json allowlists
npm run workflow:tool-guard -- github_delete_repo
```

See [`docs/architecture.md`](./docs/architecture.md), [`docs/failure-scenarios.md`](./docs/failure-scenarios.md), [`docs/mcp-setup.md`](./docs/mcp-setup.md), [`docs/demo-script.md`](./docs/demo-script.md), [`docs/hallucination-checklist.md`](./docs/hallucination-checklist.md), [`docs/hallucination-retrospective.md`](./docs/hallucination-retrospective.md), [`docs/tool-catalog.md`](./docs/tool-catalog.md), and [`docs/skills-evidence.md`](./docs/skills-evidence.md) for full details.

## ADLC Governance & Architecture Compliance

This repository enforces commit provenance, PR security/static checks, and policy-as-code architecture compliance:

```bash
# Install commit-msg and post-commit provenance hooks (.git/hooks/)
npm run hooks:install

# Run ADLC architecture & human-review gate and full PR check suite
npm run adlc:arch-gate -- --base master --head HEAD
npm run adlc:pr-checks -- --base master --head HEAD --out-dir reports

# Run architecture policy-as-code checks, diff checks, drift detection, and HTML dashboard
npm run compliance:check
npm run compliance:diff -- --base master --head HEAD
npm run compliance:report
npm run compliance:drift -- --branch master --limit 10 --out-dir reports
npm run compliance:dashboard
```

- **Evidence Matrix:** [`docs/skills-evidence.md`](./docs/skills-evidence.md)
- **ADLC Docs:** [`provenance-convention.md`](./docs/adlc/provenance-convention.md), [`pre-merge-review-checklist.md`](./docs/adlc/pre-merge-review-checklist.md), [`debug-drill.md`](./docs/adlc/debug-drill.md), [`process-improvement-proposal.md`](./docs/adlc/process-improvement-proposal.md), [`governance-retrospective.md`](./docs/adlc/governance-retrospective.md), [`runbook.md`](./docs/adlc/runbook.md)
- **Compliance & Reports:** [`manual-compliance-check.md`](./docs/compliance/manual-compliance-check.md), [`ruleset-maintenance.md`](./docs/compliance/ruleset-maintenance.md), [`reports/compliance-report.md`](./reports/compliance-report.md), [`reports/drift-report.md`](./reports/drift-report.md), [`reports/pr-gate-report.md`](./reports/pr-gate-report.md), [`reports/compliance-dashboard.html`](./reports/compliance-dashboard.html)

## Deliverables Checklist

- [x] Working Issue Tracker API and tests (`src/`, `tests/`, `GET /issues?status=&priority=&sort=priority`)
- [x] `CLAUDE.md` with project context, standards, and agent routing
- [x] Cursor project rules (`.cursor/rules/project-guidelines.mdc`) — *unverified in live Cursor IDE (manual demo required)*
- [x] GitHub Copilot repository instructions & prompts (`.github/copilot-instructions.md`, `.github/prompts/`) — *unverified in live Copilot IDE (manual demo required)*
- [x] Three subagent definitions (`.claude/agents/{planner,developer,reviewer}.md`)
- [x] Three reusable skill definitions (`.claude/skills/{feature-planning,implementation,code-review}/SKILL.md`)
- [x] Two workflow commands (`.claude/commands/{implement-feature,review-changes}.md`)
- [x] Filesystem, GitHub, and SQLite MCP configuration & documentation (`.mcp.json`, `docs/mcp-setup.md`) — *all three verified live in Claude Code (`docs/evidence/mcp/`)*
- [x] Three handoff schemas (`.ai-workflow/schemas/*.schema.json`)
- [x] Checkpoint example & resume inspection (`.ai-workflow/checkpoints/issue-filtering.json`, `docs/evidence/06-checkpoint-resume.txt`)
- [x] Failure-handling documentation & captured evidence (`docs/failure-scenarios.md`, `docs/evidence/01..06`)
- [x] Fail-closed review-gate behavior and evidence (`scripts/workflow/gate.ts`, `docs/evidence/01-gate-blocked-failing-test.txt`, `docs/evidence/03-gate-passed.txt`)
- [x] README with setup, execution instructions, and checklist
- [x] Hallucination checklist for AI-generated changes and an incident retrospective (`docs/hallucination-checklist.md`, `docs/hallucination-retrospective.md`)
- [x] Tool catalog with contracts, guardrails and a tool design checklist (`docs/tool-catalog.md`)
- [x] Demo script and captured logs (`docs/demo-script.md`, `docs/evidence/`)
- [x] Live end-to-end Claude Code run of `/implement-feature` (`priority-sorting`): planner → developer → reviewer → gate, with raw transcripts (`docs/evidence/live-run/`)
- [x] Angular Issue Tracker UI (`ui/`, `GET /issues?search=`, `GET /issues/summary`, Vitest UI suite, `docs/ui.md`, `docs/evidence/ui/`) — *Note: Express backend retained instead of NestJS; manual browser E2E smoke flow documented in `docs/ui.md`*

## License

Released under the [MIT License](LICENSE).
