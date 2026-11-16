# End-to-End Demonstration Script (10–15 Minutes)

**Scenario:** *"Add filtering by status and priority to the Issue Tracker API (`GET /issues?status=&priority=`)."*

## Walkthrough Steps

1. **Project Context (1 min):**
   - Open [`CLAUDE.md`](../CLAUDE.md) and [`AGENTS.md`](../AGENTS.md) to show repository conventions, layered `src/issues/` architecture, and the **Agent Routing** table.
   - Show [`.claude/settings.json`](../.claude/settings.json) denying `git commit`, `git push`, `git merge`, `rm -rf`, and `npm publish`.

2. **Agents, Skills, Commands & MCP (2 min):**
   - Briefly show `.claude/agents/{planner,developer,reviewer}.md` tool allowlists (read-only `planner`, write-enabled `developer`, no-Edit/Write `reviewer`).
   - Show `.claude/commands/implement-feature.md` and `.mcp.json` (Filesystem, read-only GitHub via `${GITHUB_TOKEN}`, read-only SQLite `./data/issues.db`).

3. **Planning & Checkpoint (2 min):**
   - Show `.ai-workflow/checkpoints/issue-filtering.plan.json`.
   - Validate it:
     ```bash
     npm run workflow:validate -- plan .ai-workflow/checkpoints/issue-filtering.plan.json
     npm run workflow:checkpoint -- save issue-filtering planning
     ```

4. **Controlled Failure & Gate Enforcement (3 min):**
   - Show [`docs/evidence/01-gate-blocked-failing-test.txt`](./evidence/01-gate-blocked-failing-test.txt) where omitting query validation caused `tests/issues.api.test.ts` to fail and `npm run workflow:gate -- issue-filtering` to exit `1` (`Gate 2 FAILED`).
   - Show [`docs/evidence/02-review-changes-requested.json`](./evidence/02-review-changes-requested.json) recording the reviewer's `high` finding.

5. **Fix, Passing Gate & Final Report (3 min):**
   - Show `validateIssueFilter` in `src/issues/validation.ts` and parameterized SQL in `src/issues/repository.ts`.
   - Run live verification:
     ```bash
     npm run typecheck
     npm test
     npm run workflow:gate -- issue-filtering
     ```
   - Highlight the final line: `Human approval required before merge.`

6. **Reliability Demos (2 min):**
   - Partial output rejection: [`docs/evidence/04-partial-output-rejected.txt`](./evidence/04-partial-output-rejected.txt)
   - Invalid tool rejection: [`docs/evidence/05-invalid-tool-rejected.txt`](./evidence/05-invalid-tool-rejected.txt)
   - Checkpoint resume inspection: [`docs/evidence/06-checkpoint-resume.txt`](./evidence/06-checkpoint-resume.txt)

7. **Cross-Tool Portability (1–2 min):**
   - Show `.cursor/rules/project-guidelines.mdc` and `.github/prompts/{implement-feature,review-changes}.prompt.md` as lightweight equivalents for Cursor and GitHub Copilot.
