---
name: checkcode-check
description: Measure and report CheckCode metrics only. Use for scans, baseline diffs, coverage or findings reports, and structural status; do not diagnose or refactor.
---

# CheckCode check

Measure structure and report evidence. Do not decide what to change.

## Boundaries

- Review-only; never edit source, tests, configuration, or baselines.
- Report findings and coverage; do not classify them as Refactor/Defer/Accept/Escalate.
- Never save or promote a baseline.

## Procedure

1. Read `AGENTS.md`, `.checkcode/config.yaml`, `principles.md`, and `exceptions.yaml`.
2. Discover baselines with `checkcode baseline list`.
3. Produce a report:
   ```bash
   checkcode scan
   ```
   This writes `.checkcode/reports/report.json` and `summary.md`. Use `--format json` or `--format summary` for stdout.
4. When a baseline exists and change analysis is requested:
   ```bash
   checkcode diff --baseline <name> --format json
   ```
5. Read coverage and issues before conclusions. If coverage is incomplete or issues contain parse/read errors, state the limitation.
6. Report scope, baseline, coverage, key metrics, findings, and the report paths. Stop there.

## Do not

- Suggest a refactor, classify findings, or write a plan.
- Change thresholds or exclude source to improve the report.
- Modify or accept a baseline.
