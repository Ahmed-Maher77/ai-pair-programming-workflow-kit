# AI Provenance & ADLC Commit Convention

This document defines the mandatory commit trailer convention, optional per-file provenance markers, and automated provenance ledger (`.ai-workflow/provenance.jsonl`) for `ai-pair-programming-workflow-kit`.

## 1. Required Commit Trailers

Every commit on governed branches must include an ADLC checklist trailer and AI provenance trailers in the commit message footer (the trailing paragraph of the commit message):

```text
<type or imperative summary>

<optional body>

ADLC-Checklist: verified
AI-Assisted: yes|no
AI-Tool: <tool-name>
Human-Reviewed-By: <human-reviewer-name>
```

### Trailer Rules

| Trailer | Required | Allowed Values / Constraints |
| --- | --- | --- |
| `ADLC-Checklist` | Always | `verified` (or `pass`/`passed`), or a comma-separated list of verified items from `tests`, `typecheck`, `arch`, `security`, `scope`. Must not be empty or a placeholder (`todo`, `tbd`, `n/a`). |
| `AI-Assisted` | Always | `yes` or `no` (case-insensitive). |
| `AI-Tool` | Required when `AI-Assisted: yes` | Concrete tool/model family name (for example `antigravity`, `claude-code`, `cursor`, `copilot`). Must not be a placeholder (`tbd`, `todo`, `n/a`, `none`, `unknown`, `<name>`). When `AI-Assisted: no`, omit it or set to `none`. |
| `Human-Reviewed-By` | Required when `AI-Assisted: yes` | Full name or handle of the human reviewer who inspected the diff and test output. Must not be empty, a placeholder, or an AI tool name. |

### Prohibited Attribution

Do **not** add `Co-authored-by:` lines attributing commits to an AI assistant, LLM, or bot (for example `Claude`, `Anthropic`, `OpenAI`, `Copilot`, `Cursor`, `Gemini`, `Antigravity`). Use the structured `AI-Assisted`, `AI-Tool`, and `Human-Reviewed-By` trailers above instead.

## 2. Optional Per-File Provenance Markers

For files or sections substantially authored or modified with AI assistance, authors may optionally place a single-line marker near the top of the file:

```ts
// @ai-provenance: assisted=yes tool=antigravity reviewed-by="Ahmed Maher"
```

Rules for per-file markers:
- Supported comment prefixes: `// @ai-provenance:`, `/* @ai-provenance: ... */`, `# @ai-provenance:`.
- `assisted=yes` requires non-empty `tool=` and `reviewed-by=` attributes (or a valid `Human-Reviewed-By` trailer on the introducing commit).
- `scripts/adlc/provenance.ts` scans changed files for `@ai-provenance` markers and records them alongside commit trailers in `.ai-workflow/provenance.jsonl`.

## 3. Provenance Ledger (`.ai-workflow/provenance.jsonl`)

When hooks are installed via `npm run hooks:install`, the `post-commit` hook runs `scripts/adlc/provenance.ts record-commit HEAD` after every commit and appends a JSON Lines record to `.ai-workflow/provenance.jsonl`:

```json
{
  "recordedAt": "2026-12-02T14:30:00.000Z",
  "commit": "<40-char sha>",
  "branch": "feat/adlc-governance",
  "author": "Name <email>",
  "authorDate": "2026-12-02T14:30:00+02:00",
  "subject": "Add provenance hooks",
  "aiAssisted": true,
  "aiTool": "antigravity",
  "humanReviewedBy": "Ahmed Maher",
  "adlcChecklist": "verified",
  "filesChanged": ["scripts/adlc/provenance.ts"],
  "fileMarkers": []
}
```

- Entries are deduplicated by `commit` SHA.
- Commits that touch **only** `.ai-workflow/provenance.jsonl` (ledger sync commits) are skipped by `post-commit` so the working tree remains clean.

## 4. Installing & Verifying Hooks

```bash
# Install commit-msg and post-commit hooks into .git/hooks/
npm run hooks:install

# Validate a commit message file manually
npm run adlc:provenance -- check-msg .git/COMMIT_EDITMSG

# Record an existing commit into .ai-workflow/provenance.jsonl
npm run adlc:provenance -- record-commit HEAD

# Validate all commits in a branch range
npm run adlc:provenance -- check-range master HEAD
```

## Tests-Not-Needed Exception

The architecture gate (`npm run adlc:arch-gate`) requires every AI-assisted commit that changes production code (`src/`, `scripts/`, `ui/src/`) to change a test file (`tests/`, `*.test.ts`, `*.spec.ts`) **in the same commit**. Tests edited in another commit do not count. When a change genuinely needs no new test (for example a pure rename or comment-only edit covered by existing tests), add a trailer with a concrete reason:

```text
Tests-Not-Needed: pure rename, behaviour covered by existing repository tests
```

Empty, very short (under 10 characters), or placeholder reasons (`todo`, `n/a`, `<reason>`) are rejected. Accepted waivers are reported as gate warnings.
