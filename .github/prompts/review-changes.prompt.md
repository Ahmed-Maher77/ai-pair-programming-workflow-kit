---
mode: ask
description: Lightweight Copilot prompt for reviewing uncommitted workspace changes against AGENTS.md and test results (no Claude Code subagent parity).
---

Review the current uncommitted changes in this repository against `AGENTS.md` and `.github/copilot-instructions.md`:

1. Inspect `git status` and the modified files under `src/` and `tests/`.
2. Check architectural boundaries (`routes.ts`, `service.ts`, `validation.ts`, `repository.ts`), input validation, parameterized SQL, and error formatting (`{ error: { code, message } }`).
3. Verify that `npm run typecheck` and `npm test` pass without skipped or weakened tests.
4. List any findings by severity (`critical`, `high`, `medium`, `low`) with file paths and suggested fixes, and state whether changes are ready for human approval.

Note: This prompt provides lightweight review guidance in GitHub Copilot and does not enforce Claude Code's read-only reviewer tool restrictions or automated gate checks.
