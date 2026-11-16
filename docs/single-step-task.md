# Single-Step Task Demo (S03-P1)

This record documents the single-step coding task required by `AI_Pair_Programming_Workflow_Kit_SPEC.md` (§6.1 item 3).

## Request

Add a validation rule to the Issue Tracker API as a small, focused change after the base implementation was green:
- `title` must be trimmed of leading/trailing whitespace.
- After trimming, `title` must be between **3 and 120 characters** (inclusive) on both issue creation (`POST /issues`) and partial updates (`PATCH /issues/:id`).
- Add automated tests covering the boundary and rejection cases.

## Files Changed

- `src/issues/validation.ts` — Updated `validateTitle` to reject trimmed titles shorter than 3 characters or longer than 120 characters with `ValidationError` (`400`, `VALIDATION_ERROR`).
- `tests/issues.api.test.ts` — Added API tests for `POST /issues` (rejects `< 3` and `> 120` chars, accepts and trims `3` and `120` char titles) and `PATCH /issues/:id` (rejects `< 3` chars, trims valid updated titles).

## Test Commands

```bash
npm run typecheck
npm test
```

## Result

- `npm run typecheck` (`tsc --noEmit`): exited with code `0` (no type errors).
- `npm test` (`vitest run`): exited with code `0` — **2 test files passed, 21 tests passed** (`tests/issues.repository.test.ts`: 5 passed; `tests/issues.api.test.ts`: 16 passed).
