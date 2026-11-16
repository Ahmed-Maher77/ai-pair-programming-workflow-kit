# Shared Engineering Standards

This document defines tool-neutral engineering conventions for the **AI Pair Programming Workflow Kit** repository. AI assistants (Claude Code, Cursor, GitHub Copilot) and human contributors should follow these standards consistently.

## Code Style & TypeScript Conventions

- **Runtime & Module System:** Node.js 24+, TypeScript with strict mode (`"strict": true`), ESM (`"type": "module"`, `"module": "NodeNext"`).
- **Relative Imports:** Use `.js` extensions in TypeScript relative imports (e.g., `import { openDatabase } from './db.js';`) as required by `NodeNext` module resolution.
- **Layered Architecture:** Keep HTTP routing (`routes.ts`), business logic (`service.ts`), validation (`validation.ts`), and SQLite persistence (`repository.ts`) separated.
- **Pure Validation:** Validate and normalize external inputs at the boundary (`validation.ts`) before passing them to repositories.
- **Error Handling:** Throw typed `AppError` subclasses (`ValidationError`, `NotFoundError`) so the centralized Express error handler in `src/app.ts` returns consistent JSON responses:
  ```json
  { "error": { "code": "ERROR_CODE", "message": "Human-readable details" } }
  ```
- **No Unnecessary Dependencies:** Use Node.js built-ins (`node:sqlite`, `node:crypto`, `node:fs`, `node:path`) instead of native-addon packages.

## Testing Standards

- **Test Runner:** Vitest (`npm test`) and Supertest for HTTP integration tests.
- **Isolation:** Always use `:memory:` SQLite databases in tests (`openDatabase(':memory:')`) and close the database in `afterEach`.
- **Integrity:** Never weaken, skip, or delete assertions to make a test suite pass. Report failures honestly.
- **Verification:** Run `npm run typecheck` and `npm test` after every code change.

## Safety & Repository Boundaries

- **No Autonomous Git Mutations:** Do not run `git commit`, `git push`, `git merge`, or deploy commands without explicit human approval.
- **No Destructive DB Operations:** Do not drop tables or delete database files outside disposable test runs.
- **Secrets:** Never commit `.env` files, API keys, or tokens. Use `.env.example` for placeholders.
