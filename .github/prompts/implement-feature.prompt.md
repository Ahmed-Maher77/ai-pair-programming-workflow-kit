---
mode: agent
description: Lightweight Copilot prompt for planning, implementing, testing, and reviewing a feature following AGENTS.md (no Claude Code subagent parity).
---

Follow the shared engineering standards in `AGENTS.md` and `.github/copilot-instructions.md` to implement the requested feature:

1. **Plan First:** Summarize requirements, affected files, implementation steps, and tests to add before editing code.
2. **Implement Cleanly:** Keep `routes.ts`, `service.ts`, `validation.ts`, and `repository.ts` separated under `src/issues/`. Use parameterized SQL and `ValidationError` / `NotFoundError`.
3. **Test:** Add unit and API integration tests using `:memory:` SQLite databases.
4. **Verify:** Run `npm run typecheck` and `npm test`. Report results honestly.
5. **Human Boundary:** Do not run `git commit`, `git push`, or `git merge`.

Note: This prompt provides lightweight single-session guidance in GitHub Copilot and does not replicate Claude Code's isolated subagents, tool-allowlist enforcement, or automated handoff gates.
