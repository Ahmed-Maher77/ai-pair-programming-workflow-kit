# Architecture Rule-Set Maintenance Guide (S05-P3)

This document governs how `ARCH-001` through `ARCH-006` in [`scripts/compliance/rules.ts`](../../scripts/compliance/rules.ts) and `SA-001` through `SA-005` in [`scripts/adlc/static-analysis.ts`](../../scripts/adlc/static-analysis.ts) are extended, promoted, waived, and retired.

## 1. Current Rule Taxonomy

| Rule ID | Name | Default Severity | Scope | Enforcement Location |
| --- | --- | --- | --- | --- |
| `ARCH-001` | `routes-thin` | `error` | `src/**/routes.ts` | `check-compliance`, `check-diff`, `drift` |
| `ARCH-002` | `service-owns-business-rules` | `error` (`warning` for `scripts/*.ts` repo bypass) | `src/**/service.ts`, `scripts/*.ts` | `check-compliance`, `check-diff`, `drift` |
| `ARCH-003` | `repository-only-sql` | `error` (`warning` for `update()` read-modify-write) | `src/**/repository.ts` | `check-compliance`, `check-diff`, `drift` |
| `ARCH-004` | `validation-separate` | `error` | `src/**/validation.ts`, `routes.ts`, `repository.ts` | `check-compliance`, `check-diff`, `drift` |
| `ARCH-005` | `js-import-extensions` | `error` | `src/**/*.ts`, `scripts/**/*.ts`, `tests/**/*.ts` | `check-compliance`, `check-diff`, `drift` |
| `ARCH-006` | `parameterised-sql` | `error` (concatenation or any `${...}` interpolation in `.prepare()`/`.exec()` SQL unless allowlisted) | `src/**/*.ts`, `scripts/**/*.ts` | `check-compliance`, `check-diff`, `drift` |

## 2. Adding a New Rule

1. **Assign the next sequential ID** (`ARCH-007`, etc.) in `ARCHITECTURE_RULES` inside `scripts/compliance/rules.ts`.
2. **Start as `warning` for pre-existing patterns:** When a new rule flags existing repository code, introduce it at `warning` severity first (or `error` only for net-new defects caught by `compliance:diff --fail-on-new-warnings`).
3. **Add positive and negative unit tests** in `tests/compliance/rules.test.ts` proving:
   - valid code passes with `0` violations;
   - synthetic violations trigger the exact `ruleId` and `severity`;
   - likely lookalike syntax (such as `RegExp.exec()` vs `db.exec()` for `ARCH-006`) does not produce false positives.
4. **Run drift baseline** (`npm run compliance:drift -- --branch master --limit 10`) to observe historical impact before enabling CI blocking.
5. **Update documentation** (`docs/compliance/ruleset-maintenance.md` and `docs/compliance/manual-compliance-check.md`).

## 3. Severity Promotion (`warning` -> `error`)

Promote a `warning` check to `error` only after:
1. All active occurrences in `reports/compliance-report.json` are resolved (`warningCount === 0` for that rule).
2. `npm run compliance:drift` confirms no recent commits reintroduce the pattern.
3. `npm run compliance:check -- --strict` passes cleanly on the target branch.

## 4. Handling False Positives & Scoped Waivers

- **False positive in AST logic (preferred fix):** Narrow the AST predicate in `scripts/compliance/rules.ts` and add a regression test in `tests/compliance/rules.test.ts` (never weaken existing rule assertions).
- **Intentional one-off exception (rare):** If an exception cannot be avoided without over-engineering:
  - Document the scope, technical justification, and expiry date in the PR description and in `docs/compliance/manual-compliance-check.md`.
  - Keep waivers scoped to a specific file/rule rather than disabling the rule globally.

## 5. Deprecation & Ownership

- **Owners:** Repository maintainers reviewing `.github/workflows/adlc-pr-gate.yml` and `AGENTS.md`.
- **Deprecating a rule:** Mark the rule as deprecated in this table for one release cycle, remove its enforcement branch only after replacement rules or tests cover the invariant, and retain historical rule IDs as retired (never reuse an existing `ARCH-XXX` ID for a different rule).
- **Review Cadence:** Review `reports/drift-report.md` and `reports/compliance-dashboard.html` monthly or whenever `AGENTS.md` introduces a new architectural invariant.

## ARCH-006 Interpolation Allowlist

Any `${...}` inside a `.prepare()` / `.exec()` SQL template is an error unless the identifier is listed in `SQL_INTERPOLATION_ALLOWLIST` in [`scripts/compliance/rules.ts`](../../scripts/compliance/rules.ts) for that file. Entries are plain identifiers (never calls or property access) that are built only from static, code-owned fragments; adding one requires code review and a justification in the doc comment next to the allowlist.
