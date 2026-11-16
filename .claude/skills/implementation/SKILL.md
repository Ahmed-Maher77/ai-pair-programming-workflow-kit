---
name: implementation
description: Implements an approved ImplementationPlan following project conventions, adds tests, runs checks, and produces an ImplementationReport JSON.
---

# Implementation

## Purpose

Execute an approved `ImplementationPlan`, write corresponding unit and integration tests, run verification commands, and produce a structured `ImplementationReport` JSON.

## When to Use

- After an `ImplementationPlan` has been validated with `status: "ready"` and approved at Gate 1.
- When addressing specific `findings` from a `changes_requested` `ReviewReport`.

## Required Inputs

- A validated `ImplementationPlan` JSON (with `status: "ready"`).
- Optional: A `ReviewReport` JSON if this is a targeted correction pass.

## Step-by-Step Instructions

1. Review the `ImplementationPlan` (`affected_files`, `implementation_steps`, `tests_to_add`, `acceptance_criteria`).
2. Implement each step following `AGENTS.md` and `CLAUDE.md` (strict TypeScript, layered separation, parameterized queries, typed error classes).
3. Add or update unit and integration tests covering happy paths, edge cases, and error cases.
4. Run `npm run typecheck` and `npm test` and record exact commands and outcomes.
5. Write the `ImplementationReport` JSON (using `"completed"`, `"partial"`, or `"blocked"` honestly) and validate it with `npm run workflow:validate -- report <file>`.

## Constraints and Safety Rules

- Stay strictly within the scope of the approved `ImplementationPlan` (or the requested review fixes).
- Never skip, disable, or weaken tests to make a suite pass.
- Never run `git commit`, `git push`, `git merge`, or deploy commands.
- Never place secrets or tokens in source files, tests, or reports.

## Expected Output Format

A JSON object conforming to `.ai-workflow/schemas/implementation-report.schema.json`:

```json
{
  "task_id": "string",
  "status": "completed | partial | blocked",
  "changed_files": ["string"],
  "tests_added": ["string"],
  "commands_executed": ["string"],
  "test_results": ["string"],
  "known_limitations": ["string"],
  "follow_up_required": ["string"]
}
```

## Completion Criteria

- The report JSON passes `npm run workflow:validate -- report <file>`.
- `npm run typecheck` and `npm test` were executed after the final edit and their exact results are recorded.
- All `changed_files` and `tests_added` are accurately listed.
