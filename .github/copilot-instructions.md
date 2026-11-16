# GitHub Copilot Instructions

When generating or modifying code in this repository, follow the shared engineering standards in [`AGENTS.md`](../AGENTS.md):

- **Stack:** Node.js 24+, TypeScript (strict ESM with `NodeNext` and `.js` relative import extensions), Express 4, built-in `node:sqlite` (`DatabaseSync`), Vitest, Supertest.
- **Architecture:** Keep `routes.ts`, `service.ts`, `validation.ts`, and `repository.ts` separated under `src/issues/`. Use `createApp(db)` in `src/app.ts` without binding a port.
- **Errors:** Use `ValidationError` (400) and `NotFoundError` (404) from `src/errors.ts` to produce `{ "error": { "code", "message" } }`.
- **Verification:** Validate changes with `npm run typecheck` and `npm test` using `:memory:` SQLite databases.
- **Safety:** Do not commit, push, merge, weaken tests, or include secrets in code.
