# CLAUDE.md

Project guidance for Claude Code when working in `ai-pair-programming-workflow-kit`.

## Project Purpose

This repository is the **AI Pair Programming Workflow Kit** demonstration application: a minimal **Issue Tracker REST API** built to showcase structured AI-assisted software engineering workflows (project context, reusable instructions, specialized subagents, MCP tools, and quality gates).

## Repository Structure

```text
ai-pair-programming-workflow-kit/
├── AGENTS.md                        # Tool-neutral shared engineering standards
├── CLAUDE.md                        # Claude Code project context & guardrails
├── README.md                        # Setup, run, and test instructions
├── package.json                     # Scripts and dependencies (ESM, TypeScript)
├── tsconfig.json                    # Strict TypeScript config (NodeNext)
├── .cursor/rules/project-guidelines.mdc
├── .github/copilot-instructions.md
├── scripts/
│   └── seed.ts                      # Seeds ~8 sample issues into SQLite
├── src/
│   ├── app.ts                       # Express app factory createApp(db) (no listen)
│   ├── server.ts                    # HTTP server entrypoint + graceful shutdown
│   ├── db.ts                        # node:sqlite DatabaseSync connection & schema migration
│   ├── errors.ts                    # AppError, ValidationError, NotFoundError
│   └── issues/
│       ├── types.ts                 # Issue domain types & status/priority constants
│       ├── validation.ts            # Input validation & normalization
│       ├── repository.ts            # SQLite queries (IssueRepository)
│       ├── service.ts               # Business logic (IssueService)
│       └── routes.ts                # Express /issues router
└── tests/
    ├── issues.repository.test.ts    # Repository unit tests (:memory: DB)
    └── issues.api.test.ts           # Supertest API integration tests
└── ui/                              # Angular Issue Tracker frontend (Vitest + proxy.conf.json)
    └── src/app/
        ├── core/                    # Issue models & typed IssueApiService
        └── features/issues/         # Signal store, issues-page, filters, table, form, details
```

## Technology Stack & Commands

- **Stack:** Node.js 24 (ESM), TypeScript 5, Express 4, built-in `node:sqlite` (`DatabaseSync`), Vitest, Supertest, `tsx`, Angular 21 (standalone components, signals, Vitest).
- **Commands:**
  - `npm run dev` — Start development server with `tsx watch src/server.ts`
  - `npm run dev:ui` — Start Angular UI dev server (`http://localhost:4200`, proxies `/api` to `:3000`)
  - `npm run build` — Compile TypeScript to `dist/`
  - `npm run typecheck` — Run `tsc --noEmit`
  - `npm test` — Run API/workflow Vitest suite followed by Angular UI Vitest suite (`test:all`)
  - `npm run test:ui` — Run Angular UI Vitest suite (`npm --prefix ui test -- --watch=false`)
  - `npm run seed` — Populate the SQLite database (`DATABASE_PATH`, default `./data/issues.db`) with sample issues

## Coding Conventions

Follow the shared engineering standards in [`AGENTS.md`](./AGENTS.md). In particular:
- Use `.js` extensions on all relative TypeScript imports (`NodeNext` resolution).
- Keep `routes.ts` thin, `service.ts` responsible for business rules/IDs/timestamps, `validation.ts` for input checks, and `repository.ts` for SQL.
- Return `{ "error": { "code", "message" } }` with `400` or `404` on client errors.

## Testing Instructions

- Run `npm run typecheck` and `npm test` before reporting any task complete.
- Tests must use `openDatabase(':memory:')` and clean up with `db.close()` in `afterEach`.
- Cover both repository behavior (`tests/issues.repository.test.ts`) and HTTP endpoints (`tests/issues.api.test.ts`).

## Architectural Decisions

1. **Built-in `node:sqlite` (`DatabaseSync`):** Chosen to avoid native C++ build dependencies (`better-sqlite3`, `sqlite3`) while keeping synchronous, zero-config SQLite persistence.
2. **`createApp(db)` Factory Separation:** `src/app.ts` exports `createApp(db)` without calling `.listen()`, allowing Supertest integration tests to inject an `:memory:` database cleanly.
3. **Filtering via parameterised SQL:** `GET /issues?status=&priority=` filters by either or both (invalid values → `400`), built with `?` placeholders only — never string-concatenated SQL. This was delivered through the `issue-filtering` workflow run (see `.ai-workflow/checkpoints/` and `docs/evidence/`).

## Restricted & Risky Operations

- **No Git Mutations:** Do NOT run `git commit`, `git push`, `git merge`, or deployment commands. Leave changes for human review and approval.
- **No Destructive Database Operations:** Do NOT run `DROP TABLE`, `TRUNCATE`, or delete production/local `.db` files unless explicitly instructed.
- **No Secrets in Files:** Never write tokens, passwords, or `.env` secrets into source files, prompts, or documentation.
- **No Test Weakening:** Never skip, disable, or loosen tests to force a passing result.

## Agent Routing

Use the specialized subagents in `.claude/agents/` and reusable skills in `.claude/skills/` for multi-step feature work:

| Request / Stage | Subagent | Skill | Required Output |
| --- | --- | --- | --- |
| New feature analysis, scope, or file impact | `planner` (read-only + read-only MCP) | `feature-planning` | `.ai-workflow/checkpoints/<task_id>.plan.json` (`ImplementationPlan`) |
| Code & test implementation, targeted fixes | `developer` (Read/Edit/Write/Grep/Glob/Bash) | `implementation` | `.ai-workflow/checkpoints/<task_id>.report.json` (`ImplementationReport`) |
| Independent code review & check verification | `reviewer` (read-only + Bash, no Edit/Write) | `code-review` | `.ai-workflow/checkpoints/<task_id>.review.json` (`ReviewReport`) |

- **Workflow Commands:**
  - `/implement-feature <task_id> <request>` — Orchestrates `planner` -> Gate 1 -> `developer` -> Gate 2 -> `reviewer` -> Gate 3.
  - `/review-changes <task_id>` — Runs checks and delegates read-only review of uncommitted changes to `reviewer`.
- **Gates (Fail-Closed):**
  - **Gate 1 (Plan Approval):** `ImplementationPlan` is valid and `status` is `"ready"` (stop for human input if `"needs_clarification"`).
  - **Gate 2 (Implementation Validation):** `ImplementationReport` is valid, `status` is `"completed"`, and `npm test` exits `0`.
  - **Gate 3 (Code Review):** `ReviewReport` is valid, `decision` is `"approved"`, zero `critical`/`high` findings exist, and human approval is required before merge.
  - Enforce Gates 1–3 via `npm run workflow:gate -- <task_id>`.
- **Checkpoint Location:** Workflow state is persisted in `.ai-workflow/checkpoints/<task_id>.json` via `npm run workflow:checkpoint -- save|show|resume <task_id>`. Always run `resume` before continuing an interrupted session so `git status --porcelain` flags any workspace drift.
