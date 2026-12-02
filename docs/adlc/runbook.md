# Project ADLC Operational Runbook (S04-P3)

This runbook describes day-to-day engineering, AI pair programming, governance gate, and compliance operations for `ai-pair-programming-workflow-kit`.

## 1. Prerequisites & Developer Onboarding

- **Runtime:** Node.js `24+` (uses built-in `node:sqlite`), npm, Git.
- **One-time setup:**
  ```bash
  npm ci
  npm --prefix ui ci
  npm run hooks:install
  ```
- `npm run hooks:install` copies `.githooks/commit-msg` and `.githooks/post-commit` into `.git/hooks/` without modifying `git config`.

## 2. Standard Feature Workflow

1. **Create a feature branch** from `master`/`main` (never commit directly to the default branch).
2. **Plan -> Implement -> Review** (for multi-step features):
   - Use `.claude/commands/implement-feature.md` (`planner` -> Gate 1 -> `developer` -> Gate 2 -> `reviewer` -> Gate 3) and persist checkpoints with `npm run workflow:checkpoint`.
   - Validate all three gates fail-closed via `npm run workflow:gate -- <task_id>`.
3. **Commit with ADLC & Provenance Trailers** (enforced by `.githooks/commit-msg`):
   ```text
   <concise imperative summary>

   ADLC-Checklist: verified
   AI-Assisted: yes
   AI-Tool: antigravity
   Human-Reviewed-By: <Human Reviewer Name>
   ```
   - Never add AI `Co-authored-by:` lines.
   - `.githooks/post-commit` automatically appends commit metadata, trailers, changed files, and any `@ai-provenance` file markers to `.ai-workflow/provenance.jsonl`.
   - Before pushing/opening a PR, commit `.ai-workflow/provenance.jsonl` so the provenance ledger travels with the branch (the hook skips ledger-only sync commits).

## 3. Local Verification Commands

Run these before opening or updating a pull request:

```bash
# 1. Typecheck & full test suite (backend + workflow + ADLC + compliance + Angular UI)
npm run typecheck
npm test

# 2. ADLC architecture & human-review gate
npm run adlc:arch-gate -- --base master --head HEAD

# 3. Security & static analysis
npm run adlc:secret-scan
npm run adlc:static-analysis

# 4. Architecture policy-as-code & diff checks
npm run compliance:check
npm run compliance:diff -- --base master --head HEAD

# 5. Full PR gate bundle + compliance reports & dashboard
npm run adlc:pr-checks -- --base master --head HEAD --out-dir reports
npm run compliance:report
npm run compliance:drift -- --branch master --limit 10 --out-dir reports
npm run compliance:dashboard
```

## 4. CI Pipeline Behavior (`.github/workflows/adlc-pr-gate.yml`)

On every pull request targeting `master` or `main`:
1. Installs root and Angular UI dependencies (`npm ci`, `npm --prefix ui ci`).
2. Runs `npm run typecheck` and `npm test`.
3. Runs `npm run adlc:pr-checks` (handoff schema validation, tool allowlist check, test-weakening diff guard, `npm audit`, secret scan, TypeScript static analysis, and architecture gate).
4. Runs `npm run compliance:report`, `npm run compliance:diff`, `npm run compliance:drift`, and `npm run compliance:dashboard`.
5. Uploads `reports/` (`pr-gate-report.{json,md}`, `compliance-report.{json,md}`, `drift-report.{json,md}`, `compliance-dashboard.html`) as the `adlc-compliance-reports` artifact (`if: always()`).

## 5. Failure Triage Playbooks

| Failure Signal | Likely Cause | Action |
| --- | --- | --- |
| `[PROVENANCE BLOCKED]` on `git commit` | Missing `ADLC-Checklist`, `AI-Assisted`, `AI-Tool`, or `Human-Reviewed-By`, or prohibited AI `Co-authored-by` line | Amend commit message using the template in `docs/adlc/provenance-convention.md` and re-run `git commit`. |
| `[ARCH GATE BLOCKED]` — no human review or no tests | AI-assisted commit lacks `Human-Reviewed-By`, or changed `src/`/`scripts/`/`ui/src/` without any test file in `tests/` or `*.spec.ts` | Have a human review the diff, add unit/API/UI tests covering the change, and update trailers. |
| `[SECRET SCAN]` failure | Tracked `.env*` file (other than `.env.example`) or credential pattern matched | Remove the secret immediately, rotate the credential if ever pushed, and load from environment variables. |
| `[STATIC ANALYSIS]` `SA-001`..`SA-005` | `eval`/`new Function`, explicit `any`, dynamic `exec`/`execSync`, empty `catch`, or `console.log` in `src/issues/` | Replace with typed code, `execFileSync`, explicit error handling, or structured errors. |
| `[DIFF COMPLIANCE]` `ARCH-001`..`ARCH-006` | Layer boundary leak, missing `.js` extension, or unparameterised SQL | Move logic to the proper layer (`routes` -> `service` -> `repository`, `validation` pure), add `.js`, and bind parameters with `?`. |
| `npm audit` failure on production deps | High/critical vulnerability in `dependencies` | Upgrade/patch the dependency, regenerate `package-lock.json`, and re-run `npm audit --omit=dev`. |

## 6. Break-Glass & Exception Policy

- CI gates are **fail-closed**; never bypass branch protection or weaken tests to pass a check.
- If an emergency hotfix requires a temporary rule waiver, document the scope, expiration date, and follow-up remediation issue in the PR description and run a post-incident review using [`docs/adlc/governance-retrospective.md`](./governance-retrospective.md).
- For rule false positives or severity adjustments, follow [`docs/compliance/ruleset-maintenance.md`](../compliance/ruleset-maintenance.md).
