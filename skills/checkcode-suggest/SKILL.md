---
name: checkcode-suggest
description: Diagnose CheckCode findings and produce a bounded refactor plan. Use after a check report when the user wants suggestions, classification, scope, risk, or a plan; never edit code.
---

# CheckCode suggest

Turn evidence into a reviewable plan. Do not implement it.

## Preconditions

- Read the latest `.checkcode/reports/report.json` or run `checkcode-check` first.
- Read `.checkcode/config.yaml`, `principles.md`, and relevant source.

## Procedure

1. Separate measured evidence from inferred design issues.
2. Inspect functions and call sites before diagnosing.
3. For each candidate record: evidence, diagnosis hypothesis, proposed intervention, expected benefit, risk, and verification.
4. Classify as **Refactor**, **Defer**, **Accept**, or **Escalate**. Defer and Accept require a rationale.
5. Write the plan to `.checkcode/refactor/<YYYY-MM-DD>-<slug>.md`.
6. Stop and ask for approval. Never edit source, tests, config, or baselines.

## Plan template

```md
# Refactor plan: <slug>

- Baseline: <name>
- Coverage: <complete/incomplete>
- Budget: <bounded scope>

## Candidates

| Candidate | Evidence | Diagnosis | Decision | Risk |
| --- | --- | --- | --- | --- |

## Proposed change

## Verification

- Tests:
- Typecheck/build:
- Rescan/diff:

## Status

Proposed - awaiting approval.
```

## Prohibited

- Splitting mechanically, padding, deleting lines, suppressing findings, changing thresholds, rewriting tests, or updating baselines to satisfy metrics.
- Changing public interfaces or behavior without explicit authorization.
