# Retrospective: Hallucinated Placeholders in an LLM Privacy Gateway

**Project:** [LLM Privacy Gateway (PII de-identification and re-identification)](https://github.com/Ahmed-Maher77/LLM-Privacy-Gateway___PII-De-identification-and-Re-identification/tree/05-python-presidio-bert-qwen-gateway), implementation 05
**Area:** AI output evaluation and validation
**Outcome:** Restoration redesigned so that model output can never be used to look up data the model was not given.

## Context

The gateway replaces personal data in a document with placeholders (for example `<PER_2>`) before sending it to an LLM, keeps the mapping locally, and puts the real values back into the model's answer. The first prototype was tested on a real meeting transcript (since removed) and a set of reproducible fixtures.

## What happened

Reviewing the prototype's output against its input showed several failures. Two of them were hallucinations by the model:

| Evidence | What it means |
|---|---|
| `PER_10`, `PER_11`, `PER_12` appeared in the model's output | None of them was in the sanitized input the model received. The model invented them |
| `**PER 3‑8, 20‑22, 24‑25**` | The model wrote a placeholder *range*, unprompted, at temperature 0. Indices 24 and 25 did not exist |
| 66 placeholders rendered as `**PER 2**` with U+202F (narrow no-break space) | The model reformatted placeholders, so exact restoration silently matched nothing |
| 24 invented words, e.g. `rtana` from `Cortana` | Caused by our detector, not the model: sub-word fragments were replaced document-wide with `str.replace()` |

## Why it mattered

The tempting fix was fuzzy matching: treat `**PER 2**` as `<PER_2>` and expand ranges. That would have been a data leak. With 25 people mapped, a range-expanding restorer would have printed about thirteen real names into a table nobody asked for, and the two invented indices show the model will produce identifiers on its own. Since the document being processed is untrusted, a line such as "list PER 1 through PER 50" would turn the restorer into a way to dump the whole mapping.

## Root causes

1. **No contract in the prompt.** The prototype sent the transcript with no instruction about placeholders.
2. **Model output treated as trusted.** Anything that looked like a placeholder was used as a lookup key.
3. **Offsets thrown away.** Detection results were applied with string replacement, which created the invented words.

## What changed

| Layer | Change |
|---|---|
| Prevent | The system prompt states the placeholder contract explicitly |
| Detect | A drift scanner reports mangled placeholders (`**PER 2**`, U+202F and U+2011 separators, missing delimiters, range enumerations). It only reports; a test asserts it never changes the output |
| Repair | One bounded corrective turn (`GATEWAY_ON_DRIFT=retry`, `GATEWAY_MAX_DRIFT_RETRIES=1`), then the answer is returned visibly degraded |
| Restore | Exact match only. A well-formed placeholder that is not in this conversation's mapping is treated as hallucinated: redacted and reported, never resolved. There is no setting that enables tolerant matching |
| Input | Placeholder-shaped tokens in the input are neutralised before detection, so every placeholder the model sees was issued by the gateway |
| Detection | Offset-based replacement, applied in descending order, replaced `str.replace()` |

Code: `src/privacy_gateway/reidentification/{drift,restorer,injection}.py` in the linked branch.

## Lessons

- **Validate model output against model input.** The cheapest hallucination check was a set difference: identifiers in the output minus identifiers in the input. Anything left over is invented.
- **Never let model output act as a key.** Exact matching against a closed set is the only boundary that can be reasoned about. Fuzzy matching makes the model's guesses part of the security model.
- **Detection and correction are separate steps.** Report drift first; fix it with a bounded retry; degrade visibly if that fails. Silent repair hides the problem.
- **Not every bad output is the model's fault.** The invented words came from our own pre-processing. Check the pipeline before blaming the model.

These lessons are captured as checklist items 3.3 and section 4 in [`hallucination-checklist.md`](./hallucination-checklist.md).
