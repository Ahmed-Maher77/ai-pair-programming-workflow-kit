---
name: feature-planning
description: Converts any feature or change request into a structured, validated ImplementationPlan JSON grounded in repository context.
---

# Feature Planning

## Purpose

Convert a feature or change request into a concrete, verifiable `ImplementationPlan` JSON before any code is written.

## When to Use

- Whenever a new feature, endpoint, bug fix, or multi-file change is requested.
- Before delegating implementation work to the `developer` subagent.

## Required Inputs

- `task_id`: Short, URL-safe identifier for the task.
- Feature request or issue description (and optional GitHub issue/PR context).
- Access to repository files (`CLAUDE.md`, `AGENTS.md`, `src/`, `tests/`) and database schema if applicable.

## Step-by-Step Instructions

1. Read `CLAUDE.md` and `AGENTS.md` to confirm architectural boundaries, naming conventions, and restricted operations.
2. Inspect the relevant source files, tests, and database schema (using read-only tools or read-only MCP servers).
3. Break the request into explicit, testable `requirements` and `acceptance_criteria`.
4. If requirements are materially ambiguous, record the open questions in `risks` and set `status` to `"needs_clarification"`.
5. List all `affected_files`, ordered `implementation_steps`, and `tests_to_add`.
6. Emit the `ImplementationPlan` JSON and validate it with `npm run workflow:validate -- plan <file>`.

## Constraints and Safety Rules

- Do not modify, create, or delete source or test files during planning.
- Do not invent requirements when the request is ambiguous; ask for clarification.
- Do not execute `git commit`, `git push`, `git merge`, or destructive database commands.

## Expected Output Format

A JSON object conforming to `.ai-workflow/schemas/implementation-plan.schema.json`:

```json
{
  "task_id": "string",
  "summary": "string",
  "requirements": ["string"],
  "acceptance_criteria": ["string"],
  "affected_files": ["string"],
  "implementation_steps": ["string"],
  "tests_to_add": ["string"],
  "risks": ["string"],
  "status": "ready | needs_clarification"
}
```

## Completion Criteria

- The plan JSON passes `npm run workflow:validate -- plan <file>`.
- Every requirement maps to concrete files, steps, and tests.
- If `status` is `"needs_clarification"`, the workflow stops for human input before implementation.
