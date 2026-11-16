# Workflow Architecture

This document describes the AI Pair Programming Workflow Kit architecture implemented in this repository.

## High-Level Flow

```mermaid
flowchart TD
    U["Developer Feature Request"] --> M["Main Agent / Orchestrator"]
    M --> C["Project Instructions and Rules (CLAUDE.md, AGENTS.md)"]
    M --> P["Planner Subagent"]
    P --> H1["Structured Implementation Plan (.plan.json)"]
    H1 --> D["Developer Subagent"]
    D --> T["Tests and Implementation (.report.json)"]
    T --> R["Reviewer Subagent"]
    R --> G{"Review Gate (workflow:gate)"}
    G -->|Approved| F["Final Report and Human Approval"]
    G -->|Changes Required / Blocked| D
    M <--> S["Reusable Skills and Commands"]
    M <--> X["MCP Tools: Filesystem, GitHub, SQLite"]
```

## Components

1. **Project Context & Guardrails:**
   - [`AGENTS.md`](../AGENTS.md) defines tool-neutral coding, testing, and safety standards.
   - [`CLAUDE.md`](../CLAUDE.md) adds Claude Code repository context, commands, architectural decisions, and **Agent Routing**.
   - [`.claude/settings.json`](../.claude/settings.json) enforces `permissions.allow` (`npm test`, `npm run typecheck`) and `permissions.deny` (`git commit`, `git push`, `git merge`, `rm -rf`, `npm publish`).

2. **Specialized Subagents (`.claude/agents/`):**
   - `planner.md`: Read-only (`Read`, `Grep`, `Glob`, read-only MCP). Outputs `ImplementationPlan`.
   - `developer.md`: Implementation (`Read`, `Edit`, `Write`, `Grep`, `Glob`, `Bash`). Outputs `ImplementationReport`.
   - `reviewer.md`: Read-only verification (`Read`, `Grep`, `Glob`, `Bash` — no `Edit`/`Write`). Outputs `ReviewReport`.

3. **Reusable Skills & Commands (`.claude/skills/`, `.claude/commands/`):**
   - Skills: `feature-planning`, `implementation`, `code-review` (generic, reusable across features).
   - Commands: `/implement-feature` and `/review-changes`.

4. **Structured Handoffs, Checkpoints & Fail-Closed Gates (`.ai-workflow/`, `scripts/workflow/`):**
   - JSON Schemas (draft 2020-12) in `.ai-workflow/schemas/`.
   - `validate-handoff.ts`: Validates handoff JSON against schemas using Ajv.
   - `checkpoint.ts`: Persists stage and artifact paths to `.ai-workflow/checkpoints/<task_id>.json` and inspects `git status --porcelain` on `resume`.
   - `gate.ts`: Fail-closed evaluator requiring valid `ready` plan, valid `completed` report, `npm test` exit `0` (with bounded timeout + 1 retry), and valid `approved` review with zero `critical`/`high` findings.
   - `tool-guard.ts`: Validates requested tool names against `.claude/agents/*.md` allowlists and `.mcp.json`.

5. **Supporting Tools (`.cursor/`, `.github/`):**
   - Cursor project rules (`.cursor/rules/project-guidelines.mdc`) and GitHub Copilot instructions/prompts (`.github/copilot-instructions.md`, `.github/prompts/`) provide lightweight single-session guidance without claiming parity with Claude Code subagents.
