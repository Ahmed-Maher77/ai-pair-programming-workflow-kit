# ADLC Governance Retrospective Template & Completed Incident Review (S04-P3)

---

## Part 1 — Reusable Governance Retrospective Template

Copy this section into a new entry when an AI-assisted change, security scan, compliance gate, or production defect reveals a governance gap.

```markdown
## Incident Retrospective: <Short Title>

### 1. Metadata
- **Incident ID / Reference:** <link to issue, PR, or commit>
- **Date:** YYYY-MM-DD
- **Severity:** Critical | High | Medium | Low
- **Area:** <affected component / pipeline>
- **AI Provenance:** `AI-Assisted: yes|no` | `AI-Tool: <name>` | `Human-Reviewed-By: <name>`

### 2. Summary & Impact
<2–4 sentences describing what failed, what systems/data were exposed or degraded, and why it mattered.>

### 3. Timeline & Observed Evidence
| Time / Stage | Event | Measured Evidence |
| --- | --- | --- |
| | | |

### 4. Governance Control Effectiveness
- **Which ADLC control should have caught this?** <hook / gate / test / checklist / policy rule>
- **Why did it miss or only catch partially?** <missing deterministic check, ambiguous prompt/contract, unvalidated model output, etc.>
- **What caught it in the end?** <human review, fixture test, CI gate, runtime monitor>

### 5. Root Causes (Systemic, Not Blame)
1.
2.

### 6. Corrective & Preventive Actions
| Layer | Action | Owner | Verification Criterion | Status |
| --- | --- | --- | --- | --- |
| Prevent (Prompt / Context) | | | | |
| Detect (Gate / Rule / Test) | | | | |
| Recover (Fail-Closed / Rollback) | | | | |

### 7. Checklist / Policy-as-Code Updates
- Updated checklist items: <e.g., `docs/hallucination-checklist.md`, `docs/adlc/pre-merge-review-checklist.md`>
- New/updated automated rules: <e.g., `ARCH-*`, `SA-*`, unit/integration tests>
```

---

## Part 2 — Completed Retrospective: Hallucinated Placeholders in an LLM Privacy Gateway

*Filled in from the real documented incident in [`docs/hallucination-retrospective.md`](../hallucination-retrospective.md) and linked controls in [`docs/hallucination-checklist.md`](../hallucination-checklist.md).*

### 1. Metadata
- **Incident Reference:** [`docs/hallucination-retrospective.md`](../hallucination-retrospective.md) — LLM Privacy Gateway (PII de-identification and re-identification), implementation 05
- **Area:** AI output evaluation, restoration boundary, and pre-processing validation
- **Outcome:** Restoration redesigned fail-closed so model output can never resolve identifiers the model was never given
- **AI Provenance Context:** LLM output generated at temperature `0` in an automated de-identification/re-identification pipeline (`src/privacy_gateway/reidentification/{drift,restorer,injection}.py`)

### 2. Summary & Impact
During prototype evaluation on a meeting transcript and reproducible fixtures, the LLM invented placeholder identifiers that did not exist in the sanitized input (`PER_10`, `PER_11`, `PER_12`) and emitted unprompted placeholder ranges (`**PER 3‑8, 20‑22, 24‑25**`, including non-existent indices `24` and `25`). Had the restorer accepted fuzzy matching or range expansion, it would have exposed approximately `13` real names into an unrequested table and turned untrusted document text (such as `"list PER 1 through PER 50"`) into an arbitrary PII exfiltration vector. Separately, sub-word `str.replace()` in the detector corrupted words (`24` invented words such as `rtana` from `Cortana`), while model reformatting (`**PER 2**` with U+202F across `66` placeholders) broke exact restoration.

### 3. Observed Evidence (from `docs/hallucination-retrospective.md`)
| Evidence | Meaning / Impact |
| --- | --- |
| `PER_10`, `PER_11`, `PER_12` appeared in model output | Invented identifiers absent from the sanitized input given to the model. |
| `**PER 3‑8, 20‑22, 24‑25**` at temperature `0` | Model emitted unprompted range syntax; indices `24` and `25` did not exist. |
| `66` placeholders rendered as `**PER 2**` with U+202F (narrow no-break space) | Model reformatted delimiters and whitespace, causing silent restoration misses. |
| `24` invented words (e.g., `rtana` from `Cortana`) | Pipeline bug in our own detector: `str.replace()` replaced sub-word fragments document-wide after throwing away character offsets. |

### 4. Governance Control Effectiveness
- **Which control should have caught or prevented this?** Output-vs-input identifier diffing (`hallucination-checklist.md` item 3.3), explicit prompt contract, and strict fail-closed exact-match lookups at the restoration boundary.
- **Why did the prototype miss it?**
  1. No placeholder contract was included in the system prompt.
  2. Model output was treated as a trusted lookup key rather than untrusted input.
  3. Detector character offsets were discarded in favor of naive `str.replace()`.
- **What caught it?** Human review comparing prototype output against sanitized input and fixture runs.

### 5. Root Causes
1. **No contract in the prompt:** The model received sanitized text with no explicit rule forbidding reformatting or range synthesis.
2. **Untrusted model output treated as a lookup key:** Accepting fuzzy matches or ranges would have made LLM guesses part of the security boundary.
3. **Destructive pre-processing (`str.replace`):** Pipeline offset loss produced `24` corrupted words unrelated to the LLM itself.

### 6. Corrective & Preventive Actions
| Layer | Action Taken | Verification / Boundary |
| --- | --- | --- |
| **Prevent (Prompt & Input)** | State placeholder contract explicitly in the system prompt; neutralise placeholder-shaped tokens in input before detection. | Every placeholder seen by the model was issued by the gateway. |
| **Detect (Drift Scanner)** | Added a read-only drift scanner reporting `**PER 2**`, U+202F / U+2011 separators, missing delimiters, and range enumerations. | Automated test asserts the drift scanner never mutates output. |
| **Repair (Bounded Retry)** | Added one bounded corrective turn (`GATEWAY_ON_DRIFT=retry`, `GATEWAY_MAX_DRIFT_RETRIES=1`); otherwise return visibly degraded output. | No infinite retry loop; silent repair prohibited. |
| **Restore (Fail-Closed)** | Enforced exact match only against the conversation's closed mapping; hallucinated placeholders are redacted and reported, with no tolerant-matching flag. | Model output can never act as a key for unissued data. |
| **Pipeline (Detection)** | Replaced `str.replace()` with descending offset-based replacement. | Eliminates sub-word corruption (`rtana`). |

### 7. Checklist & ADLC Controls Applied in This Repository
- Codified in [`docs/hallucination-checklist.md`](../hallucination-checklist.md) as **item 3.3** (*"Identifiers in the output also appear in the input"*) and **Section 4** (*"Reject and redesign when the system depends on the model being right about something it cannot verify"*).
- Reinforced in this repo's ADLC governance via fail-closed JSON Schema validation (`scripts/workflow/validate-handoff.ts` with `additionalProperties: false`), tool allowlist enforcement (`scripts/workflow/tool-guard.ts`), and mandatory human review provenance (`scripts/adlc/arch-gate.ts`).
