# Report schema v1.0

CheckCode emits a single JSON document. The schema version is `schemaVersion` and changes only for incompatible field changes; additive fields keep the same version.

## Top-level fields

| Field | Meaning |
|---|---|
| `schemaVersion` | `"1.0"` for this schema |
| `tool` | `{ name: "checkcode", version }` |
| `project.root` | Absolute analyzed root with POSIX separators |
| `project.source` | `"git"` or `"filesystem"`: how files were selected |
| `analyzers` | Registered adapters: id, version, languages, extensions, coverage note |
| `coverage` | Counts and completeness (see below) |
| `summary` | File, function, cycle, issue, finding and total physical LOC counts |
| `files` | Per-file physical LOC and function records |
| `cycles` | Cyclic strongly connected components (member paths) |
| `findings` | Policy findings with metric, value, threshold and advisory/gate severity |
| `exceptions` | Loaded policy exceptions with applied/expired/unmatched status and matched finding ids |
| `issues` | Parse, read and unresolved-import issues |
| `skipped` | Excluded files, unsupported-language files, skipped directories |

## Coverage

`selectedFiles` are source candidates after exclusions; `analyzedFiles` were measured; `unsupportedFiles` have no adapter; `failedFiles` had read or parse errors; `excludedFiles` matched a glob; `testFiles`, `generatedFiles` and `vendorFiles` are category counts. `complete` is true only when no read or parse failure occurred. Unsupported and unresolved inputs are reported separately and never converted into zero metrics.

## Function records

Each function has a stable `identifier`, a `qualifiedName`, `name`, `kind`, 1-based `startLine`/`endLine`, `physicalLoc`, and `cyclomaticComplexity` (or `null` when unavailable). See [Metric definitions](../concepts/metrics.md) for definitions.

## Issues

`code` is one of `parse-error`, `read-error`, `unsupported-construct`, `unresolved-import`. Each issue has `path` and `message`; parse and read errors make the report incomplete.

## Findings and exceptions

Threshold findings are advisory by default and become `gate` only when the gate is enabled for that metric. Exceptions never delete raw metrics or findings: an applied exception downgrades the matching finding to `advisory` and records the match under `exceptions`; expired exceptions record `status: "expired"` without affecting findings.

## Markdown

The default Markdown summary is generated from the same report model as JSON and includes a threshold scorecard, historical baselines and a Mermaid trend when history is available, a Biggest changes section with the largest file/function deltas, Top files/functions with heat bars, findings, and coverage. The full Markdown report (`--format markdown`) expands the tables (Top 15 functions, full issues/exceptions). Baseline bundles store only the summary. Use JSON for complete file and function records.

## Determinism

Reports contain no timestamps or absolute per-file paths, and arrays are sorted. Repeated scans of unchanged source produce identical JSON. Baseline snapshots add volatile metadata separately.
