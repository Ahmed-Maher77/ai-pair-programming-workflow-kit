# ADLC Process-Improvement Proposal (S04-P3)

## 1. Problem Statement & Observed Baseline

Phase 1 of `ai-pair-programming-workflow-kit` established subagent definitions (`.claude/agents/`), handoff JSON schemas (`.ai-workflow/schemas/`), and a local workflow gate (`scripts/workflow/gate.ts`). However, baseline inspection across the repository identified four governance gaps:

1. **No commit-level ADLC or AI-provenance enforcement:** Before this branch, commits had no machine-checked checklist trailer, no `AI-Assisted` / `AI-Tool` / `Human-Reviewed-By` provenance record, and no append-only audit ledger.
2. **No automated PR CI gate:** `.github/` contained only Copilot instructions (`copilot-instructions.md`, `.github/prompts/`) and zero GitHub Actions workflows enforcing `typecheck`, `npm test`, `npm audit`, secret scanning, or static analysis on pull requests.
3. **Architecture rules existed only as prose:** Layered boundaries in `AGENTS.md` and `CLAUDE.md` relied on manual reviewer inspection. A manual audit of baseline `master` (`5d3476a`) in [`docs/compliance/manual-compliance-check.md`](../compliance/manual-compliance-check.md) found `7` violations (`V-01`–`V-07`), of which `3` (`V-01` seed bypassing `IssueService`, `V-04` read-modify-write merge in `IssueRepository.update()`, and `V-07` template-clause interpolation in `findAll()`) represent structural drift risks.
4. **Lessons from real AI incidents lacked enforceable pre-merge templates:** [`docs/hallucination-retrospective.md`](../hallucination-retrospective.md) documented an incident where unvalidated model output caused invented identifiers (`PER_10`, `PER_11`, `PER_12`) and 66 mangled placeholders, yet the repo lacked a standardized governance retrospective template and operational runbook.

## 2. Proposed Changes

| Initiative | Control Mechanism | Target Gap |
| --- | --- | --- |
| **P1: Provenance & Checklist Hooks** | `.githooks/commit-msg` + `.githooks/post-commit` installed via `npm run hooks:install`, validating `ADLC-Checklist`, `AI-Assisted`, `AI-Tool`, and `Human-Reviewed-By` trailers and recording every commit in `.ai-workflow/provenance.jsonl`. | Gap 1 |
| **P2: Fail-Closed Architecture Gate & PR CI** | `scripts/adlc/arch-gate.ts`, `scripts/adlc/pr-checks.ts`, `scripts/adlc/secret-scan.ts`, `scripts/adlc/static-analysis.ts`, and `.github/workflows/adlc-pr-gate.yml` running on every PR targeting `master`/`main`. | Gaps 1 & 2 |
| **P3: Policy-as-Code & Drift Dashboard** | `scripts/compliance/rules.ts` (`ARCH-001`–`ARCH-006`), `check-diff.ts`, `drift.ts`, and `dashboard.ts` generating JSON, Markdown, and HTML compliance artifacts in CI. | Gap 3 |
| **P4: Governance Runbook & Retrospectives** | `docs/adlc/runbook.md`, `docs/adlc/pre-merge-review-checklist.md`, `docs/adlc/governance-retrospective.md`, and `docs/compliance/ruleset-maintenance.md`. | Gap 4 |

## 3. Measurable Baseline vs. Target KPIs

| Metric | Baseline (`5d3476a`) | Target (Post-Adoption) | Verification Source |
| --- | --- | --- | --- |
| Commits with machine-validated ADLC & provenance trailers | `0%` (not enforced) | `100%` of commits on feature branches | `npm run adlc:provenance -- check-range master HEAD` |
| AI-assisted code PRs with `Human-Reviewed-By` + tests | Unenforced | `100%` (fail-closed in CI) | `npm run adlc:arch-gate` |
| Automated PR security/static/typecheck/test runs | `0` GitHub Actions workflows | `100%` of PRs | `.github/workflows/adlc-pr-gate.yml` |
| Architecture policy-as-code `error` violations | `0` errors, `3` warnings (found once codified) | `0` errors; `0` new warnings on changed lines | `npm run compliance:diff` |
| Mean time to detect layer/SQL regression | Manual review (hours/days) | `< 15s` local / CI feedback | `docs/adlc/debug-drill.md` |

## 4. Phased Rollout Plan

1. **Phase 1 (Warning + Enforcement on New Changes):** Ship hooks (`npm run hooks:install`), `ARCH-001`–`ARCH-006` with `error` on hard boundary/SQL concatenation violations and `warning` on the `3` legacy patterns (`V-01`, `V-04`, `V-07`), and CI artifact reporting.
2. **Phase 2 (Legacy Remediation):** Refactor `scripts/seed.ts` to call `IssueService`, separate `IssueRepository.update()` merge logic, and replace template fragment interpolation in `findAll()` with static/Map-guarded statements.
3. **Phase 3 (Strict Mode):** Promote legacy `warning` checks to `error` using `--strict` once baseline warnings reach `0`, per [`docs/compliance/ruleset-maintenance.md`](../compliance/ruleset-maintenance.md).

## 5. Risks & Rollback

- **Risk:** Developer friction if local hooks fail due to missing Node/tsx on `PATH`. **Mitigation:** `scripts/adlc/install-hooks.ts` is opt-in locally via `npm run hooks:install` while CI (`.github/workflows/adlc-pr-gate.yml`) serves as the authoritative non-bypassable gate.
- **Risk:** False positives in AST rules (observed during development when `RegExp.exec()` initially matched `.exec()` in `ARCH-006`, fixed by scoping `.exec()` to DB receivers). **Mitigation:** Every rule requires positive and negative unit tests (`tests/compliance/rules.test.ts`).
- **Rollback:** Local hooks can be removed from `.git/hooks/` without affecting git history; CI workflow jobs are self-contained under `.github/workflows/adlc-pr-gate.yml` and `scripts/{adlc,compliance}/` with zero runtime impact on `src/`.
