---
name: checkcode
description: Start here for CheckCode work. Use when the user asks about code metrics, structural health, hotspots, refactor planning, or which CheckCode stage to use, without naming check, suggest, or apply.
---

# CheckCode stages

CheckCode has three stages. Do not skip a stage silently.

1. **check** - measure and report structure.
2. **suggest** - diagnose findings and write a bounded plan.
3. **apply** - implement an approved plan and verify it.

## Routing

- Measurement, scan, baseline diff, coverage, findings, "where are the hotspots?" -> `checkcode-check`.
- Diagnosis, classification, "what should we change?", scope, risk, plan -> `checkcode-suggest`.
- Implementation, "do it", "apply the plan", refactor authorization -> `checkcode-apply`.
- Ambiguous -> run `checkcode-check` first, then ask whether to produce a plan.

## Artifacts

- check: `.checkcode/reports/report.json` and `summary.md`.
- suggest: `.checkcode/refactor/<YYYY-MM-DD>-<slug>.md`.
- apply: source changes, tests, and a verification report.

## Boundaries

- This router never edits source or baselines.
- `checkcode-check` never diagnoses or edits.
- `checkcode-suggest` never edits source.
- `checkcode-apply` requires an approved plan or an explicit bounded scope.
- Baseline save/promotion is always explicit and separate.
