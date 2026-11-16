---
description: Run an independent code review on current workspace changes against requirements and quality gates.
argument-hint: <task-id> [optional focus or plan path]
---

# Review Changes Workflow

Review the current uncommitted workspace changes for:

`$ARGUMENTS`

## Steps

1. **Identify Current Changes:** Inspect `git status --porcelain` and `git diff` to determine which files have been modified or added.
2. **Load Requirements & Acceptance Criteria:** Load `.ai-workflow/checkpoints/<task_id>.plan.json` (or the specified plan path) along with `CLAUDE.md` and `AGENTS.md`. If no plan exists, note the missing baseline clearly.
3. **Verify Required Checks:** Run `npm run typecheck` and `npm test` and record exact results. Never skip or weaken tests.
4. **Delegate Review (`reviewer` subagent + `code-review` skill):** Invoke the `reviewer` subagent (read-only: `Read`, `Grep`, `Glob`, `Bash`) to evaluate correctness, architecture, edge cases, security/SQL safety, and test coverage, and write `.ai-workflow/checkpoints/<task_id>.review.json`.
5. **Validate Review & Evaluate Gate:**
   - Run `npm run workflow:validate -- review .ai-workflow/checkpoints/<task_id>.review.json`.
   - If an implementation report exists, run `npm run workflow:gate -- <task_id>` to verify fail-closed gate status.
6. **Return Findings & Decision:** Present the `decision` (`approved`, `changes_requested`, or `blocked`), `requirements_check`, and `findings` with file paths and suggested fixes. Do **not** edit files during review and do **not** commit, push, or merge automatically.
