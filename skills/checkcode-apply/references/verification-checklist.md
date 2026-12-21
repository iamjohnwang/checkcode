# Verification checklist

## Before any authorized change

- [ ] Read repository instructions and the project policy.
- [ ] Confirm review-only or explicit authorization and a bounded scope/budget.
- [ ] Run `checkcode scan --format json --out checkcode-before.json` and keep the report.
- [ ] Record coverage, issues, and the current diff against the selected baseline, if any.
- [ ] Identify relevant tests and run them to record the starting state.
- [ ] Inspect the source and call sites behind each candidate hotspot.

## During the change

- [ ] Keep changes within the authorized scope.
- [ ] Preserve external behavior and public interfaces unless authorized.
- [ ] Do not suppress findings, exclude source, change thresholds, or rewrite tests.
- [ ] Do not update a baseline to make a gate pass.

## After the change

- [ ] Run the relevant tests, type checks, and build.
- [ ] Run `checkcode scan --format json --out checkcode-after.json`.
- [ ] Compare before/after reports, or run `checkcode diff --baseline <name>` when a baseline is the agreed reference.
- [ ] Confirm the metric delta matches the intended change and check for new findings.
- [ ] Report commands actually run, failures, untested paths, remaining debt, and trade-offs.
- [ ] Leave a concise summary; do not commit, merge, or accept a baseline silently.

## If verification is incomplete

State what was not run and why. Propose the missing tests or checks. Never claim success without execution.
