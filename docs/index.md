---
layout: home
hero:
  name: CheckCode
  text: Deterministic structural metrics for code written with AI
  tagline: Measure file and function size, complexity, and dependency cycles, and track them with baselines and diffs.
  actions:
    - theme: brand
      text: Get started
      link: /guide/getting-started
    - theme: alt
      text: CLI reference
      link: /reference/cli
    - theme: alt
      text: GitHub
      link: https://github.com/iamjohnwang/checkcode
features:
  - title: Deterministic and local
    details: Static analysis only at runtime, with no LLM calls or network access. JSON output and stable metric definitions are pinned by fixtures.
  - title: Baselines and diffs
    details: Save immutable baseline bundles, compare current source against a snapshot, and see added, removed, worsening, or improving files and functions.
  - title: Policy and optional gates
    details: Thresholds are advisory by default. Configure exclusions, per-path analyzers, exceptions, and an opt-in CI gate.
  - title: Agent skills
    details: A staged skill suite helps an agent measure, diagnose, and apply approved refactors from objective metrics.
---

## What CheckCode does

CheckCode is a code metrics tool for software projects. It measures file and function size, cyclomatic complexity, and internal dependency cycles, and tracks them across the project lifecycle through baselines and diffs.

It ships as a CLI and as an installable agent skill suite, so an agent can work from objective metrics when reviewing, refactoring, or optimizing code.

## What it does not claim

Metrics are diagnostic signals, not proof of correctness or quality. CheckCode tells you where to look; it does not decide what is right. See [Philosophy and limits](/concepts/philosophy) for the reasoning behind the tool.

## Supported languages

The current adapter analyzes TypeScript and JavaScript. Other recognized source languages are reported as uncovered rather than counted as zero. See [Supported languages and coverage](/concepts/languages).
