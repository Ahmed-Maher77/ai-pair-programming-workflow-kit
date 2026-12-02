# Architecture Compliance Report

- **Generated:** 2026-12-02T14:45:48.777Z
- **Verdict:** **PASSED**
- **Files Checked:** 37
- **Rules:** 3 passed, 3 warned, 0 failed (6 total)
- **Findings:** 0 error(s), 3 warning(s)

## Per-Rule Results

| Rule ID | Rule Name | Status | Files Checked | Errors | Warnings |
| --- | --- | --- | ---: | ---: | ---: |
| ARCH-001 | Routes Stay Thin HTTP Adapters (`routes-thin`) | PASS | 1 | 0 | 0 |
| ARCH-002 | Service Layer Owns Business Rules (`service-owns-business-rules`) | WARN | 2 | 0 | 1 |
| ARCH-003 | Repository Owns SQL Persistence Only (`repository-only-sql`) | WARN | 1 | 0 | 1 |
| ARCH-004 | Validation Remains Pure and Separate (`validation-separate`) | PASS | 3 | 0 | 0 |
| ARCH-005 | NodeNext .js Relative Import Extensions (`js-import-extensions`) | PASS | 37 | 0 | 0 |
| ARCH-006 | Parameterised SQL Queries Only (`parameterised-sql`) | WARN | 26 | 0 | 1 |

## Findings

- **[WARNING] ARCH-002 (service-owns-business-rules)** `scripts/seed.ts:3` — Script imports repository directly ("../src/issues/repository.js") instead of routing through IssueService.
- **[WARNING] ARCH-003 (repository-only-sql)** `src/issues/repository.ts:137` — Repository update() performs read-modify-write merge (this.findById + object spread) rather than pure SQL persistence.
- **[WARNING] ARCH-006 (parameterised-sql)** `src/issues/repository.ts:93` — Template fragment interpolation (whereClause, orderBy) inside .prepare(); keep clauses strictly allowlisted or split into static prepared statements.
