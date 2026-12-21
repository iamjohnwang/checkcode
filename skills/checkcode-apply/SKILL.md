---
name: checkcode-apply
description: Implement an approved CheckCode refactor plan and verify it. Use when the user authorizes a plan from .checkcode/refactor or explicitly authorizes a bounded refactor.
---

# CheckCode apply

Implement exactly the approved plan and verify the result.

## Preconditions

- Read the approved plan in `.checkcode/refactor/`, or require an explicit bounded scope from the user.
- If no plan exists, stop and ask for `checkcode-suggest` or explicit authorization.
- Never change the scope silently.

## Before editing

- Record the current scan and relevant test state.
- Identify the tests and checks that cover the affected code.

## During editing

- Keep changes within the plan's scope and budget.
- Preserve behavior and public interfaces unless the plan authorizes a change.
- Do not mechanically split code, pad or delete lines, suppress findings, exclude source, change thresholds, rewrite tests to hide regressions, or update a baseline to pass a gate.

## Verification

- Run relevant tests, type checks, and build where available.
- Re-run `checkcode scan` and compare with the pre-change report or selected baseline.
- Report commands actually run, results, metric delta, untested paths, remaining debt, and residual risk.
- Update the plan status to applied or partially applied.

Never claim tests passed unless they were executed successfully. Do not commit, merge, or accept a baseline silently.
