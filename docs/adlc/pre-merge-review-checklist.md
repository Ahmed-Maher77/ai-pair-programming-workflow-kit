# Pre-Merge Review Checklist

Every pull request targeting `main` or `master` must satisfy every applicable item below before a human maintainer approves and merges it.

## 1. Provenance & ADLC Commit Governance

- [ ] Every commit on the branch includes `ADLC-Checklist`, `AI-Assisted`, and (when `AI-Assisted: yes`) `AI-Tool` and `Human-Reviewed-By` trailers (`docs/adlc/provenance-convention.md`).
- [ ] No commit contains an AI `Co-authored-by:` line.
- [ ] `.ai-workflow/provenance.jsonl` is up to date for commits recorded on the branch (`npm run adlc:provenance -- check-range <base> HEAD`).
- [ ] Any `@ai-provenance` file markers have valid `tool=` and `reviewed-by=` fields.

## 2. Architecture & Policy-as-Code Compliance

- [ ] `npm run compliance:check` exits `0` with zero `error`-severity violations.
- [ ] `npm run compliance:diff -- --base <base> --head HEAD` passes with zero new violations on changed lines.
- [ ] Routes (`src/issues/routes.ts`) remain thin HTTP adapters with no repository, validation, or SQL imports.
- [ ] Business rules, IDs, and timestamps live in `src/issues/service.ts`.
- [ ] SQL queries live in `src/issues/repository.ts` and use `?` parameter placeholders only.
- [ ] Validation (`src/issues/validation.ts`) stays pure and free of Express/SQLite dependencies.
- [ ] All relative imports in `src/`, `scripts/`, and `tests/` use `.js` extensions (`NodeNext`).

## 3. Functional Correctness & Tests

- [ ] `npm run typecheck` (`tsc --noEmit`) exits `0`.
- [ ] `npm test` (Vitest backend/workflow/ADLC/compliance suite + Angular UI suite) exits `0`.
- [ ] AI-assisted production code changes are accompanied by tests (`npm run adlc:arch-gate -- --base <base> --head HEAD`).
- [ ] Tests use `:memory:` SQLite databases (`openDatabase(':memory:')`) and close them in `afterEach`.
- [ ] Test diffs contain no weakened, skipped (`.skip`, `xit`), or focused (`.only`) assertions.

## 4. Security, Secrets & Static Analysis

- [ ] Secret scan (`npm run adlc:secret-scan`) finds zero leaked keys, tokens, or tracked `.env` files.
- [ ] Static analysis (`npm run adlc:static-analysis`) reports zero `SA-001`–`SA-005` findings (`eval`, explicit `any`, unsafe `exec`, empty `catch`, domain `console.log`).
- [ ] `npm audit --audit-level=high` reports zero unaddressed high/critical vulnerabilities (or documented triage in the PR).
- [ ] All new inputs are validated at the boundary and errors map to `{ "error": { "code", "message" } }`.

## 5. AI Handoffs & Hallucination Grounding

- [ ] If the change used `.claude/commands/implement-feature.md`, `npm run workflow:gate -- <task_id>` passed all three gates.
- [ ] All items in [`docs/hallucination-checklist.md`](../hallucination-checklist.md) were checked (no invented packages, APIs, env vars, or unverified numeric claims).
- [ ] Every numeric claim in docs or PR descriptions comes directly from executed commands or generated `reports/` artifacts.

## 6. Human Sign-Off

- [ ] A human reviewer inspected the full `git diff`, verified CI artifacts (`pr-gate-report`, `compliance-report`, `drift-report`, `compliance-dashboard.html`), and approved the PR.
