# Hallucination Checklist for AI-Generated Changes

Use this before accepting any plan, diff, or answer produced by an AI assistant in this repository. Each item says **what to check**, **how to check it**, and, where this kit automates the check, **which script does it**.

A hallucination is output that looks plausible but is not grounded in the repository, the documentation, or the input the model was given. Common forms are invented APIs, invented files, invented identifiers, and confident claims that were never verified.

## 1. Code and dependencies

| # | Check | How to verify | Automated by |
|---|---|---|---|
| 1.1 | Every imported package exists and is already declared | `npm ls <pkg>`; look for it in `package.json`. A new dependency needs an explicit reason in the plan | — |
| 1.2 | Every function or method that is called actually exists, with that signature | Go to the definition in the editor, or `grep -rn "functionName" src/`. Check the official docs for library APIs (e.g. `node:sqlite` `DatabaseSync`, Express 4) | `npm run typecheck` catches most of these |
| 1.3 | Relative imports use `.js` extensions and point at real files | `npm run typecheck` (NodeNext resolution fails on a missing file) | `npm run typecheck` |
| 1.4 | No invented configuration keys, environment variables, or CLI flags | Search the repo for the key; check the tool's `--help` | — |
| 1.5 | SQL uses `?` placeholders and real column names | Compare against the schema in `src/db.ts` | Repository tests (`tests/issues.repository.test.ts`) |

## 2. Workflow and tool use

| # | Check | How to verify | Automated by |
|---|---|---|---|
| 2.1 | The agent only called tools it is allowed to use | Tool names must appear in the agent's frontmatter allowlist or `.mcp.json` | `npm run workflow:tool-guard -- <tool>` |
| 2.2 | Handoffs (plan, report, review) contain every required field and nothing extra | JSON Schema with `additionalProperties: false` | `scripts/workflow/validate-handoff.ts` |
| 2.3 | "Tests pass" is a claim, not evidence | Re-run `npm test` yourself; the gate runs it independently of the agent's report | `npm run workflow:gate -- <task_id>` |
| 2.4 | Files listed in `ImplementationReport.files_changed` match the real diff | `git status --porcelain` and `git diff --stat` | `npm run workflow:checkpoint -- resume <task_id>` flags drift |
| 2.5 | Test changes did not weaken assertions to make a failing test pass | Review the test diff on its own before the source diff | Reviewer agent (`code-review` skill) |

## 3. Claims and explanations

| # | Check | How to verify |
|---|---|---|
| 3.1 | Every factual claim about a library, version, or default has a source | Ask for the doc link, then open it. No link means unverified |
| 3.2 | Every number (latency, cost, count, percentage) can be reproduced | Find the command or file that produced it |
| 3.3 | Identifiers in the output also appear in the input | For any generated text that references IDs, names, or placeholders, diff them against what the model was actually given (see the incident below) |
| 3.4 | "I updated X" matches the repository | Open the file. Agents sometimes describe an edit they did not apply |

## 4. Deciding what to do with a hallucination

- **Edit** when the mistake is local (one wrong method name, one wrong flag) and the rest of the output is grounded.
- **Regenerate with more context** when the model did not have the information it needed: add the relevant file, schema, or doc excerpt to the prompt (`CLAUDE.md`, `AGENTS.md`, or the skill file) rather than correcting the same mistake again.
- **Reject and redesign** when the system depends on the model being right about something it cannot verify. Put a deterministic check between the model output and anything that acts on it (schema validation, allowlists, exact-match lookups, tests).
- **Record it.** If the same kind of hallucination happens twice, add a rule to `AGENTS.md` or a check to `scripts/workflow/` so it cannot reach review a third time.

## Related

- [`hallucination-retrospective.md`](./hallucination-retrospective.md): a real incident where a model invented placeholder identifiers, and how it was contained.
- [`failure-scenarios.md`](./failure-scenarios.md): how this kit handles invalid tool names, partial output, and failing tests.
