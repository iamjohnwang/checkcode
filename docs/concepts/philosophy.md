# Philosophy and limits

CheckCode exists because code can now be produced faster than teams can review it line by line, while structural drift stays invisible in ordinary diffs. A file can grow to thousands of lines, a function can accumulate branches, and modules can form cycles without any single change looking unusual.

Metrics make those changes visible. They do not decide what is right.

## What metrics are for

Metrics answer "where should we look?" They do not answer "what should we change?" A large file may be cohesive. A complex function may be an explicit state machine. A dependency cycle may be a deliberate, temporary compromise.

CheckCode reports evidence: physical size, complexity, structure. Interpretation belongs to an agent or a human who inspects the code, its responsibilities, and its tests.

## Principles

- Metrics tell us where to look, not what to change.
- Design principles guide decisions; thresholds are diagnostic signals, not universal laws.
- Tests provide evidence that behavior is preserved; passing tests do not prove correctness.
- Track evolution, not an arbitrary aggregate quality score.
- Prefer explicit trade-offs over blind compliance. Sometimes the right decision is not to refactor.
- Deterministic tools measure; agents interpret and propose; humans retain authority over risk and architecture.

## What CheckCode does not claim

CheckCode does not replace tests, human review, linters, security scanners, or existing static analysis. It does not claim that a lower metric means better code, or that a healthy scan means correct, secure, or maintainable software. It reports structure and coverage; the rest requires judgement.

## A note on thresholds

Default thresholds exist to make the first scan useful. They are advisory and configurable. A threshold breach is a reason to inspect, not a verdict. A gate is opt-in because a team, not the tool, should decide which regressions are unacceptable.

## Division of work

1. The CLI discovers source, measures it, and records coverage and failures.
2. The policy layer decides which measurements become advisory findings or gated violations.
3. Baselines and diffs show what changed since an accepted state.
4. The agent skill guides review, diagnosis, authorized refactoring, and verification.
5. The human owns scope, risk, public contracts, and the decision to accept a baseline.
