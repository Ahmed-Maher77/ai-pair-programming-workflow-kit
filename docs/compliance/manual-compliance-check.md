# Manual Architecture Compliance Check (S05-P1)

- **Baseline Commit Audited:** `5d3476a` (`master`)
- **Scope Inspected:** `src/app.ts`, `src/db.ts`, `src/errors.ts`, `src/server.ts`, `src/issues/{routes,service,repository,validation,types}.ts`, `scripts/seed.ts`, `scripts/workflow/*.ts`, `tests/**/*.ts`
- **API Spec Note (Spectral):** No OpenAPI/Swagger file (`*.yaml`, `*.yml`, `*openapi*`, `*swagger*`) exists in this repository, so Spectral OpenAPI linting is not applicable.
- **Automated Cross-Check (`npm run compliance:check`):** current counts are in [`reports/compliance-report.md`](../../reports/compliance-report.md) (`ARCH-001`..`ARCH-006`).

## 1. Per-Rule Assessment Summary

| Rule | Status | Manual Findings | Automated Rule Mapping |
| --- | --- | --- | --- |
| 1. Routes stay thin (`src/issues/routes.ts`) | **Compliant** | 0 violations | `ARCH-001`: PASS |
| 2. Service owns business rules (`src/issues/service.ts`) | **Minor / Medium violations** | `V-01`, `V-02`, `V-03` | `ARCH-002`: WARN (`V-01`) |
| 3. Repository contains only SQL (`src/issues/repository.ts`) | **Minor / Medium violations** | `V-04`, `V-05` | `ARCH-003`: WARN (`V-04`) |
| 4. Validation is separate (`src/issues/validation.ts`) | **Minor boundary inconsistency** | `V-06` (dependency boundary clean) | `ARCH-004`: PASS |
| 5. `.js` import extensions (`NodeNext`) | **Compliant** | 0 violations (in `src/`, `scripts/`, `tests/`) | `ARCH-005`: PASS |
| 6. Parameterised SQL | **Medium structural risk** | `V-07` (`?` used for values; clauses interpolated) | `ARCH-006`: PASS (`V-07` clause interpolations `whereClause`/`orderBy` are now an explicit reviewed allowlist entry; any other interpolation is an error) |

---

## 2. Detailed Manual Findings

### Rule 1 — Routes Stay Thin (`src/issues/routes.ts`)
- **Observed (`src/issues/routes.ts:1-65`):** `createIssuesRouter(service)` imports only `Router` from `express` and `type IssueService` from `./service.js`. All six endpoints (`POST /`, `GET /`, `GET /summary`, `GET /:id`, `PATCH /:id`, `DELETE /:id`) forward request inputs to `service.*`, set status codes (`201`, `200`, `204`), and pass exceptions to `next(err)`.
- **Verdict:** **Compliant (0 violations).**

### Rule 2 — Service Owns Business Rules (`src/issues/service.ts`, `scripts/seed.ts`, `src/issues/validation.ts`)
- **`V-01` (Medium) — Seed script bypasses `IssueService`:**
  - *Location:* `scripts/seed.ts:3,60-78`
  - *Observation:* `seed()` imports `IssueRepository` directly and constructs `Issue` entities (`crypto.randomUUID()`, `new Date().toISOString()`) itself instead of calling `IssueService.createIssue(...)`. Any business invariant or validation rule enforced in `IssueService` / `validation.ts` is bypassed when seeding.
  - *Policy-as-code:* Caught by `ARCH-002` warning.
- **`V-02` (Low) — Missing `id` validation in `IssueService`:**
  - *Location:* `src/issues/service.ts:44-66`
  - *Observation:* `getIssueById(id)`, `updateIssue(id, rawInput)`, and `deleteIssue(id)` forward `req.params.id` straight to `repository.*` without calling a validation helper in `validation.ts` (for example checking non-empty/trimmed or UUID format). Currently an empty or whitespace `id` triggers a DB lookup and `NotFoundError` rather than boundary validation.
- **`V-03` (Low) — Default domain values assigned inside `validation.ts`:**
  - *Location:* `src/issues/validation.ts:92-96`
  - *Observation:* `validateCreateIssueInput` sets domain defaults (`description = ''`, `status = 'open'`, `priority = 'medium'`) instead of returning optional validated fields and letting `IssueService.createIssue` apply business defaults.

### Rule 3 — Repository Only SQL (`src/issues/repository.ts`, `src/db.ts`)
- **`V-04` (Medium) — Read-modify-write merge logic in `IssueRepository.update()`:**
  - *Location:* `src/issues/repository.ts:137-165`
  - *Observation:* `update(id, fields)` executes `this.findById(id)`, performs an in-memory object spread merge (`{ ...existing, ... }`), and writes back all four mutable columns. Merging partial updates into an entity is domain orchestration that belongs in `IssueService`, or else should be expressed as an atomic SQL `UPDATE` over explicitly provided columns so concurrent `PATCH` calls cannot overwrite unrelated columns with stale values.
  - *Policy-as-code:* Caught by `ARCH-003` warning.
- **`V-05` (Low) — Domain enum values duplicated between `types.ts` and DDL in `db.ts`:**
  - *Location:* `src/db.ts:32-33` vs `src/issues/types.ts:1,4`
  - *Observation:* `status IN ('open', 'in_progress', 'closed')` and `priority IN ('low', 'medium', 'high')` are hardcoded separately in `migrate()` instead of derived from `ISSUE_STATUSES` / `ISSUE_PRIORITIES`, creating drift risk if statuses/priorities change.

### Rule 4 — Validation Separate (`src/issues/validation.ts`)
- **Boundary check:** `src/issues/validation.ts:1-12` imports only `ValidationError` from `../errors.js` and domain constants/types from `./types.js` — zero Express, SQLite, repository, or service coupling. Neither `routes.ts` nor `repository.ts` imports `validation.ts`.
- **`V-06` (Low) — Asymmetric non-object handling in `validateIssueFilter`:**
  - *Location:* `src/issues/validation.ts:136-139`
  - *Observation:* While `validateCreateIssueInput` (`validation.ts:87-89`) and `validateUpdateIssueInput` (`validation.ts:105-107`) throw `ValidationError` when `raw` is not a plain object, `validateIssueFilter` silently returns `{}`. This is safe for Express `req.query`, but hides programmer errors if `service.listIssues(...)` is called directly with malformed inputs.

### Rule 5 — `.js` Import Extensions (`src/**/*.ts`, `scripts/**/*.ts`, `tests/**/*.ts`)
- **Observed:** Every relative import across `src/`, `scripts/`, and `tests/` ends in `.js` as required by `tsconfig.json` (`"moduleResolution": "NodeNext"`).
- **Scope note:** `ui/src/**/*.ts` uses Angular's bundler module resolution (`extensionless` TS imports) and is intentionally excluded from backend `NodeNext` `.js` extension enforcement.
- **Verdict:** **Compliant (0 violations).**

### Rule 6 — Parameterised SQL (`src/issues/repository.ts`, `src/db.ts`)
- **Value binding check:** All runtime column values (`id`, `title`, `description`, `status`, `priority`, `createdAt`, `LIKE` search patterns) are bound via `?` placeholders (`stmt.run(...)`, `stmt.get(...)`, `stmt.all(...)`). `escapeLikePattern` escapes `\`, `%`, and `_` with `ESCAPE '\'`.
- **`V-07` (Medium) — Template string interpolation of `whereClause` and `orderBy` inside `this.db.prepare(...)`:**
  - *Location:* `src/issues/repository.ts:16-20, 91-98`
  - *Observation:* `findAll()` interpolates `${whereClause}` and `${orderBy}` directly into the SQL template passed to `this.db.prepare(...)`. Although `conditions` only pushes static strings and `orderBy` looks up `ORDER_BY[filter.sort ?? 'default']`, `ORDER_BY` is a plain object (`Record<IssueSort | 'default', string>`) rather than a `Map` or `Object.hasOwn`-guarded lookup. If a caller invokes `repository.findAll({ sort: 'toString' as IssueSort })` bypassing `validation.ts`, `ORDER_BY[...]` evaluates to a function string and throws a SQLite syntax error.
  - *Policy-as-code:* Originally a warning from `ARCH-006` (`src/issues/repository.ts`); now accepted only via the reviewed `SQL_INTERPOLATION_ALLOWLIST` entry, so it no longer appears as a warning.

---

## 3. Recommended Prioritized Remediations

1. **Medium (`V-07`):** Guard `ORDER_BY` with a `Map` (or `Object.hasOwn` + fallback check) and/or split `findAll` into static prepared statements or explicit allowlisted clauses.
2. **Medium (`V-04`):** Either move partial-update merging into `IssueService` or issue column-specific SQL `UPDATE` statements in `IssueRepository.update()` to eliminate stale-read overwrites.
3. **Medium (`V-01`):** Refactor `scripts/seed.ts` to seed through `IssueService.createIssue(...)` so seeded records pass the same validation and business rules as API requests.
4. **Low (`V-02`, `V-03`, `V-05`, `V-06`):** Add ID validation in `validation.ts`, move creation defaults to `IssueService`, derive `db.ts` `CHECK` constraints from `ISSUE_STATUSES`/`ISSUE_PRIORITIES`, and document/unify `validateIssueFilter` non-object behavior.
