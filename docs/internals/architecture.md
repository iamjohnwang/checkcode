# Architecture

CheckCode is a code metrics tool delivered in two forms:

- a deterministic CLI that analyzes a repository and writes reports, snapshots, and diffs;
- an installable agent skill that tells an agent how to review those results and, when authorized, refactor.

The CLI does the measurement. The skill does not replace the CLI and does not contain a separate analysis engine.

## Components

| Component | Responsibility |
|---|---|
| CLI | `init`, `scan`, `baseline save/list`, `diff`; JSON and Markdown output; exit codes |
| Analyzer core | Discovery, per-file routing, aggregation, cycle detection |
| Language adapters | Parsing, functions, complexity, dependency edges for one language family |
| Policy | Configuration, exclusions, thresholds, exceptions, opt-in gate |
| Snapshots | Immutable baselines with comparable metrics and volatile metadata separated |
| Reports | Stable schema 1.0 JSON plus a Markdown rendering from the same model |
| Agent skills | Router plus check / suggest / apply stages; plans live in `.checkcode/refactor/` |

The scan core is language-neutral. v0.1 registers one adapter for TypeScript and JavaScript. Files in recognized source languages without an adapter are reported as uncovered, never as zero-metric source.

## Data flow

```text
source discovery
      |
      v
analyzer adapter per file  ->  file metrics, functions, dependency edges, issues
      |
      v
aggregation  ->  cycles, coverage, report model
      |
      +--> policy evaluation  ->  advisory / gate findings
      |
      +--> snapshot save      ->  .checkcode/baselines/<name>/snapshot.json
      |
      +--> diff against baseline  ->  new / resolved / worsening / improving
```

The same report model feeds JSON and Markdown, so the formats cannot disagree. Baselines separate `meta` from `comparable`: timestamps, Git state, and coverage live in `meta`; measured values and function identities live in `comparable`.

## Project state

```text
.checkcode/
  .gitignore        # ignores generated reports under .checkcode
  config.yaml
  principles.md
  exceptions.yaml
  reports/          # generated scan JSON and summary (not committed)
  baselines/
    v0.1.0/
      snapshot.json
      summary.md
      history.json
    v0.1.1/
      snapshot.json
      summary.md
      history.json
      diff-from-previous.json
      diff-from-previous.md
```

Configuration is optional: without a policy file, commands use built-in defaults. `checkcode init` creates the scaffold and never overwrites existing files. CheckCode's own source is separate from the state it analyzes.

## Coverage and failure model

- A missing adapter produces `unsupported` coverage, not zero metrics.
- A parse or read failure is an issue and makes the report incomplete; scans exit 2.
- Unresolved relative imports are reported and are not counted as internal edges.
- Renamed files appear as an addition and a removal; function identity survives line moves.
- Only static literal imports contribute dependency edges.

## Extensibility

A language adapter declares its id, version, languages, extensions, coverage, and a normalized `FileAnalysis`. The core owns everything else. To add a language, follow [the adapter contract](../reference/analyzers.md). Report, baseline, and policy contracts stay unchanged.

## Future work

Not currently part of CheckCode:

- additional language adapters, starting with a JVM language for mixed monorepos;
- fan-in/fan-out, duplication, cognitive complexity, architecture boundary rules;
- trend views and scheduled reporting;
- SARIF output, pull-request annotations, and packaged CI actions;
- a standalone binary for users without Node.js.

These are candidates, not commitments. The core scan, baseline, and agent workflow should be exercised first.
