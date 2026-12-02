# Architecture Compliance Drift Report

- **Generated:** 2026-12-02T14:44:11.953Z
- **Branch Analyzed:** `master`
- **Commits Analyzed:** 9 (requested last 10)
- **Active Violations:** 3
- **Resolved Violations in Window:** 1

## Commit History Trend (Oldest -> Newest)

| Commit | Date | Subject | Files | Errors | Warnings | New | Resolved |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| `b1a10b6` | 2026-11-16 | Add AI pair programming workflow kit POC | 21 | 0 | 3 | 3 | 0 |
| `92bab34` | 2026-11-16 | Add priority sorting via live workflow run and tighten review gate | 21 | 0 | 3 | 1 | 1 |
| `ad43910` | 2026-11-16 | Add Angular Issue Tracker UI with search and summary endpoints | 21 | 0 | 3 | 0 | 0 |
| `599df86` | 2026-11-16 | Restyle Issue Tracker UI to match the target design | 21 | 0 | 3 | 0 | 0 |
| `76cccaf` | 2026-11-16 | Record live MCP verification | 21 | 0 | 3 | 0 | 0 |
| `6d249ab` | 2026-12-02 | Add hallucination checklist and placeholder-hallucination retrospective | 21 | 0 | 3 | 0 | 0 |
| `945d85e` | 2026-12-02 | Add tool catalog with contracts, guardrails and design checklist | 21 | 0 | 3 | 0 | 0 |
| `e51c6b8` | 2026-12-02 | Merge hallucination docs into tool catalog branch | 21 | 0 | 3 | 0 | 0 |
| `5d3476a` | 2026-12-02 | Add UI screenshots to README | 21 | 0 | 3 | 0 | 0 |

## Violation First-Appearance Lineage

| Rule | Severity | Location | First Seen | Last Seen | Status | Details |
| --- | --- | --- | --- | --- | --- | --- |
| ARCH-002 (`service-owns-business-rules`) | WARNING | `scripts/seed.ts:3` | `b1a10b6` (2026-11-16) | `5d3476a` | ACTIVE | Script imports repository directly ("../src/issues/repository.js") instead of routing through IssueService. |
| ARCH-003 (`repository-only-sql`) | WARNING | `src/issues/repository.ts:137` | `b1a10b6` (2026-11-16) | `5d3476a` | ACTIVE | Repository update() performs read-modify-write merge (this.findById + object spread) rather than pure SQL persistence. |
| ARCH-006 (`parameterised-sql`) | WARNING | `src/issues/repository.ts:69` | `b1a10b6` (2026-11-16) | `b1a10b6` | RESOLVED | Template fragment interpolation (whereClause) inside .prepare(); keep clauses strictly allowlisted or split into static prepared statements. |
| ARCH-006 (`parameterised-sql`) | WARNING | `src/issues/repository.ts:93` | `92bab34` (2026-11-16) | `5d3476a` | ACTIVE | Template fragment interpolation (whereClause, orderBy) inside .prepare(); keep clauses strictly allowlisted or split into static prepared statements. |
