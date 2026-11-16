---
description: Run the end-to-end feature workflow (plan -> checkpoint -> implement -> test -> review -> gate) for a feature request.
argument-hint: <task-id> <feature request description>
---

# Implement Feature Workflow

Execute the structured multi-agent feature workflow for:

`$ARGUMENTS`

## Steps

1. **Parse Request:** Extract `<task_id>` (or derive a concise kebab-case `task_id` from `$ARGUMENTS`) and read the feature request alongside `CLAUDE.md` and `AGENTS.md`. If requirements are materially ambiguous, stop and ask the user for clarification.
2. **Plan (`planner` subagent + `feature-planning` skill):** Delegate to the `planner` subagent to inspect the repository and produce `.ai-workflow/checkpoints/<task_id>.plan.json` matching the `ImplementationPlan` contract.
3. **Validate Plan:** Run `npm run workflow:validate -- plan .ai-workflow/checkpoints/<task_id>.plan.json`. If invalid or partial, fail closed and request completion.
4. **Save Planning Checkpoint:** Run `npm run workflow:checkpoint -- save <task_id> planning`.
5. **Gate 1 — Plan Approval:** If the plan has `status: "needs_clarification"` or introduces scope questions, stop and request human clarification/approval before proceeding.
6. **Implement (`developer` subagent + `implementation` skill):** Delegate to the `developer` subagent to implement the approved plan, add tests, run `npm run typecheck` and `npm test`, and write `.ai-workflow/checkpoints/<task_id>.report.json`.
7. **Validate Report & Save Implementation Checkpoint:**
   - Run `npm run workflow:validate -- report .ai-workflow/checkpoints/<task_id>.report.json`.
   - Run `npm run workflow:checkpoint -- save <task_id> implementation`.
8. **Review (`reviewer` subagent + `code-review` skill):** Delegate to the `reviewer` subagent to inspect the diff, verify tests, and write `.ai-workflow/checkpoints/<task_id>.review.json`.
   - Run `npm run workflow:validate -- review .ai-workflow/checkpoints/<task_id>.review.json`.
   - Run `npm run workflow:checkpoint -- save <task_id> review`.
9. **Gate 2 & Gate 3 — Quality & Review Gate:** Run `npm run workflow:gate -- <task_id>`.
   - If the gate fails (failing tests, `changes_requested`, `critical`/`high` findings, or missing evidence), **stop** and delegate only the identified corrections back to `developer`, then re-run tests, review, and the gate.
10. **Final Report & Human Boundary:** Summarize the validated plan, implementation report, review decision, and test results. Never run `git commit`, `git push`, or `git merge`; state clearly that human approval is required before merge.
