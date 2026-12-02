# PR Governance, Security & Pre-Review Report

- **Generated:** 2026-12-02T14:44:46.241Z
- **Range:** `master...HEAD`
- **Overall Verdict:** **PASSED**

| Check | Status | Summary |
| --- | --- | --- |
| TypeScript Typecheck | PASS | tsc --noEmit exited 0. |
| Automated Test Suite | PASS | npm test exited 0. |
| Reviewer Handoff Schemas & Tool Allowlist | PASS | All 9 handoff artifact(s) and agent tool allowlists valid. |
| Diff Test-Integrity Guard | PASS | No .skip/.only/xtest weakening detected in master...HEAD. |
| npm Dependency Audit | WARN | Production dependencies pass (--omit=dev: 0 high/critical). DevDependencies report 0 high, 2 critical. |
| Secret Scan | PASS | Scanned 149 file(s); 0 secrets found. |
| Deterministic Static Analysis | PASS | Scanned 26 TypeScript file(s); errors=0, warnings=0. |
| ADLC Architecture & Human-Review Gate | PASS | Checked 5 commit(s) (5 AI-assisted); human review & test rules satisfied. |

## Details

### TypeScript Typecheck (PASS)
tsc --noEmit exited 0.

### Automated Test Suite (PASS)
npm test exited 0.
- [1m[30m[46m RUN [49m[39m[22m [36mv4.1.12 [39m[90mD:/AI - CDP/repos/ai-pair-programming-workflow-kit/ui[39m
- 
- 
- [2m Test Files [22m [1m[32m4 passed[39m[22m[90m (4)[39m
- [2m      Tests [22m [1m[32m14 passed[39m[22m[90m (14)[39m
- [2m   Start at [22m 16:44:33
- [2m   Duration [22m 3.91s[2m (transform 1.40s, setup 2.60s, import 1.38s, tests 1.17s, environment 6.18s)[22m
- 
- 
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
Scanned 149 file(s); 0 secrets found.

### Deterministic Static Analysis (PASS)
Scanned 26 TypeScript file(s); errors=0, warnings=0.

### ADLC Architecture & Human-Review Gate (PASS)
Checked 5 commit(s) (5 AI-assisted); human review & test rules satisfied.

