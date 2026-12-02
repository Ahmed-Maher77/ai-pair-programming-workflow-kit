# PR Governance, Security & Pre-Review Report

- **Generated:** 2026-12-02T18:48:52.444Z
- **Range:** `master...HEAD`
- **Overall Verdict:** **PASSED**

| Check | Status | Summary |
| --- | --- | --- |
| TypeScript Typecheck | PASS | tsc --noEmit exited 0. |
| Automated Test Suite | PASS | npm test exited 0. |
| Reviewer Handoff Schemas & Tool Allowlist | PASS | All 9 handoff artifact(s) and agent tool allowlists valid. |
| Diff Test-Integrity Guard | PASS | No .skip/.only/xtest weakening detected in master...HEAD. |
| npm Dependency Audit | WARN | Production dependencies pass (--omit=dev: 0 high/critical). DevDependencies report 0 high, 2 critical. |
| Secret Scan | PASS | Scanned 151 file(s); 0 secrets found. |
| Deterministic Static Analysis | PASS | Scanned 26 TypeScript file(s); errors=0, warnings=0. |
| ADLC Architecture & Human-Review Gate | PASS | Checked 7 commit(s) (7 AI-assisted); human review & test rules satisfied. |

## Details

### TypeScript Typecheck (PASS)
tsc --noEmit exited 0.

### Automated Test Suite (PASS)
npm test exited 0.
- [2m      Tests [22m [1m[32m14 passed[39m[22m[90m (14)[39m
- [2m   Start at [22m 20:48:18
- [2m   Duration [22m 9.29s[2m (transform 2.93s, setup 7.66s, import 3.34s, tests 3.35s, environment 13.56s)[22m
- 
- 
- (node:34348) ExperimentalWarning: SQLite is an experimental feature and might change at any time
- (Use `node --trace-warnings ...` to show where the warning was created)
- (node:36952) ExperimentalWarning: SQLite is an experimental feature and might change at any time
- (Use `node --trace-warnings ...` to show where the warning was created)
- warning: in the working copy of 'src/issues/routes.ts', LF will be replaced by CRLF the next time Git touches it
- warning: in the working copy of 'src/issues/routes.ts', LF will be replaced by CRLF the next time Git touches it
- warning: in the working copy of 'src/issues/routes.ts', LF will be replaced by CRLF the next time Git touches it
- warning: in the working copy of 'src/issues/routes.ts', LF will be replaced by CRLF the next time Git touches it
- Switched to a new branch 'feat/bad-diff'
- warning: in the working copy of 'src/issues/routes.ts', LF will be replaced by CRLF the next time Git touches it

### Reviewer Handoff Schemas & Tool Allowlist (PASS)
All 9 handoff artifact(s) and agent tool allowlists valid.
- Validated 9 handoff artifact(s); loaded 15 allowed tool(s) across 3 agents and 3 MCP servers.

### Diff Test-Integrity Guard (PASS)
No .skip/.only/xtest weakening detected in master...HEAD.

### npm Dependency Audit (WARN)
Production dependencies pass (--omit=dev: 0 high/critical). DevDependencies report 0 high, 2 critical.
- Production dependencies (--omit=dev): high=0, critical=0, moderate=0, total=0
- All dependencies (including devDependencies): high=0, critical=2, moderate=1, total=3

### Secret Scan (PASS)
Scanned 151 file(s); 0 secrets found.

### Deterministic Static Analysis (PASS)
Scanned 26 TypeScript file(s); errors=0, warnings=0.

### ADLC Architecture & Human-Review Gate (PASS)
Checked 7 commit(s) (7 AI-assisted); human review & test rules satisfied.

