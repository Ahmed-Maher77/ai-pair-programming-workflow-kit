# ADLC Debug Drill (S04-P2)

This document defines the repeatable ADLC governance debug drill and records one executed drill demonstrating deterministic, fail-closed detection of seeded architectural, static-analysis, and provenance defects.

## 1. Drill Objective & Scope

Verify that the provenance validator, policy-as-code diff checks, and static analysis fail closed (non-zero exit) when an AI-assisted change violates repository governance rules, and recover cleanly once the defect is remediated.

**What this drill demonstrates and what it does not:** the executed record below calls `provenance.ts check-msg` directly against a message file; it does not exercise git's hook mechanism. That the hook wiring itself blocks a bad commit and allows a good one is covered separately by [`tests/adlc/hooks.test.ts`](../../tests/adlc/hooks.test.ts), which runs the real `.githooks/commit-msg` script in a temporary git repository (with `core.hooksPath` pointing at `.githooks`) and asserts a bad message is rejected (no commit created) and a compliant message is accepted. Hooks are a local convenience only (`git commit --no-verify` skips them); the CI arch gate is the enforcing control.

## 2. Repeatable Drill Procedure

1. **Seed a multi-layer defect** on a disposable working-tree edit (never commit the defect):
   - Add a commit message missing `ADLC-Checklist` and `Human-Reviewed-By` while claiming `AI-Assisted: yes`.
   - Inject an architecture violation into `src/issues/routes.ts` (import `./repository.js`, embed SQL string concatenation inside `.prepare(...)`, and introduce an explicit `any` parameter).
2. **Execute the gates** and record verbatim output + exit codes:
   - `node --import tsx scripts/adlc/provenance.ts check-msg <bad-commit-msg>`
   - `npm run compliance:diff -- --base master --head HEAD --include-working-tree`
   - `npm run adlc:static-analysis`
3. **Revert the seeded defect** (`git checkout -- src/issues/routes.ts`) and verify `git diff src/` is empty.
4. **Re-run the gates** with a compliant commit message and clean working tree to confirm exit code `0`.

## 3. Executed Drill Record (2026-12-02)

### Seeded Defect

1. **Bad commit message (`<bad-commit-msg>`):**
   ```text
   Seeded defect: bypass service layer in routes

   AI-Assisted: yes
   AI-Tool: antigravity
   ```
2. **Working-tree mutation in `src/issues/routes.ts`:**
   - Line 1: Added `import { IssueRepository } from './repository.js';`
   - Lines 67–69: Added `export function unsafeDebugLookup(db: any, id: string): unknown { return db.prepare('SELECT * FROM issues WHERE id = ' + id); }`

### Observed Gate Failures

Captured verbatim in [`docs/evidence/adlc/debug-drill-caught.txt`](../evidence/adlc/debug-drill-caught.txt):

| Gate Command | Exit Code | Findings Caught |
| --- | ---: | --- |
| `node --import tsx scripts/adlc/provenance.ts check-msg <bad-commit-msg>` | `1` | `[PROVENANCE BLOCKED]` — Missing `ADLC-Checklist: verified`; missing `Human-Reviewed-By: <name>` for `AI-Assisted: yes`. |
| `npm run compliance:diff -- --base master --head HEAD --include-working-tree` | `1` | `errors=4, warnings=0` on `src/issues/routes.ts`: `ARCH-001` disallowed import `./repository.js` (line 1); `ARCH-001` `.prepare()` call (line 69); `ARCH-001` inline SQL (line 69); `ARCH-006` SQL string concatenation inside `.prepare()` (line 69). |
| `npm run adlc:static-analysis` | `1` | `Scanned 24 file(s); errors=1, warnings=0`: `SA-002 (no-explicit-any)` at `src/issues/routes.ts:68`. |

### Remediation & Clean Verification

After restoring `src/issues/routes.ts` (`git diff src/` empty) and supplying valid trailers (`ADLC-Checklist: verified`, `AI-Assisted: yes`, `AI-Tool: antigravity`, `Human-Reviewed-By: Ahmed Maher`), all three gates returned exit `0` in [`docs/evidence/adlc/debug-drill-clean.txt`](../evidence/adlc/debug-drill-clean.txt):

- `provenance.ts check-msg`: `[PROVENANCE OK] ADLC-Checklist=verified, AI-Assisted=yes` (`EXIT_CODE: 0`)
- `compliance:diff`: `[DIFF COMPLIANCE] master...HEAD: changedFiles=20, evaluatedTsFiles=13, errors=0, warnings=0` (`EXIT_CODE: 0`)
- `adlc:static-analysis`: `[STATIC ANALYSIS] Scanned 24 file(s); errors=0, warnings=0` (`EXIT_CODE: 0`)
