---
name: code-review
description: Performs an independent, read-only review of implemented changes against requirements, tests, and safety rules to produce a ReviewReport JSON.
---

# Code Review

## Purpose

Verify that an implementation satisfies its requirements, follows project standards, passes all automated checks, and introduces no security or data-integrity regressions.

## When to Use

- After the `developer` subagent produces an `ImplementationReport`.
- Whenever `/review-changes` is invoked on uncommitted workspace changes.

## Required Inputs

- The `ImplementationPlan` (requirements and acceptance criteria).
- The `ImplementationReport` (changed files, tests added, commands executed).
- Current repository diff (`git status`, `git diff`) and test/typecheck outputs.

## Step-by-Step Instructions

1. Inspect the changed files and diff against `AGENTS.md` and `CLAUDE.md`.
2. Verify each requirement in the plan against actual code and test evidence (`pass`, `fail`, or `not_verified`).
3. Run `npm run typecheck` and `npm test` independently to confirm results.
4. Check for edge cases, SQL injection or validation gaps, missing error handling, or weakened tests.
5. Record any issues in `findings` with `severity` (`critical`, `high`, `medium`, `low`), `file`, `description`, and `suggested_fix`.
6. Set `decision` to `"approved"` only if all requirements pass, all checks pass, and zero `critical` or `high` findings exist; otherwise set `"changes_requested"` or `"blocked"`.
7. Emit the `ReviewReport` JSON and validate it with `npm run workflow:validate -- review <file>`.

## Constraints and Safety Rules

- Do not modify, create, or delete source or test files during review.
- Never approve changes when tests fail, were not run, or have unresolved `critical`/`high` findings.
- Never run `git commit`, `git push`, or `git merge`.

## Expected Output Format

A JSON object conforming to `.ai-workflow/schemas/review-report.schema.json`:

```json
{
  "task_id": "string",
  "decision": "approved | changes_requested | blocked",
  "requirements_check": [
    {
      "requirement": "string",
      "result": "pass | fail | not_verified",
      "evidence": "string"
    }
  ],
  "findings": [
    {
      "severity": "critical | high | medium | low",
      "file": "string",
      "description": "string",
      "suggested_fix": "string"
    }
  ],
  "tests_verified": ["string"],
  "reason": "string"
}
```

## Completion Criteria

- The review JSON passes `npm run workflow:validate -- review <file>`.
- Every requirement has an explicit check result and evidence.
- The review gate (`npm run workflow:gate -- <task_id>`) can evaluate the review deterministically.
