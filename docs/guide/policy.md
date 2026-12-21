# Project policy

CheckCode reads `.checkcode/config.yaml` (and optionally `.checkcode/exceptions.yaml`) from the project root. The root is the nearest directory containing `.checkcode/config.yaml`; without one, commands use the current directory and the built-in defaults: file LOC 800, function LOC 80, complexity 25, any dependency cycle, gate disabled. This applies consistently to `scan`, `baseline save`, and `diff`. `checkcode init` writes an editable copy of the defaults.

## config.yaml

```yaml
schemaVersion: 1
include:
  - "**/*"
exclude:
  - "vendor/**"
analyzers:
  typescript:
    include:
      - "frontend/**"
      - "packages/**"
thresholds:
  fileLoc: 800
  functionLoc: 80
  complexity: 25
  dependencyCycle: true
gate:
  enabled: false
  metrics: [fileLoc, functionLoc, complexity, dependencyCycle]
```

| Field | Default | Meaning |
|---|---|---|
| `include` | `["**/*"]` | Globs a path must match to be selected |
| `exclude` | `[]` | Globs removed from selection and reported as excluded |
| `analyzers` | `{}` | Per-path analyzer mapping; ids must be registered |
| `thresholds.fileLoc` | `800` | File physical LOC finding when strictly greater |
| `thresholds.functionLoc` | `80` | Function physical LOC finding when strictly greater |
| `thresholds.complexity` | `25` | Complexity finding when greater than or equal |
| `thresholds.dependencyCycle` | `true` | Report every cyclic component when enabled |
| `gate.enabled` | `false` | Opt-in regression gate |
| `gate.metrics` | all four | Metrics that can fail the gate |

Unknown analyzer ids, unknown gate metrics, non-positive thresholds and malformed YAML fail with a path-specific message and exit code 2.

Analyzer mappings take precedence over extension selection. A path matching no mapping falls back to the registered adapter for its extension. This lets a monorepo scope an adapter to selected packages; unsupported languages are reported as uncovered.

## Advisory behavior

Thresholds are diagnostic signals. With the gate disabled, exceeding a threshold produces an `advisory` finding and the scan exits 0. Lowering a threshold does not change raw measurements.

## Gate

The gate is opt-in. With `gate.enabled: true`, findings for the configured metrics get severity `gate`, and the scan exits 1 when at least one gate finding remains after exceptions. Scanner failures always exit 2, even when a gate is enabled, and never report a healthy result.

## Exceptions

```yaml
exceptions:
  - target: src/legacy.ts
    metric: fileLoc
    rationale: Scheduled for the next refactor
    owner: platform-team
    expires: 2026-12-31
```

Fields:

- `target` (required): exact relative path or glob.
- `metric` (required): `fileLoc`, `functionLoc`, `complexity` or `dependencyCycle`.
- `rationale` (required): why the exception exists.
- `function` (optional): function identifier to narrow the match.
- `expires` (optional): `YYYY-MM-DD`, inclusive through that day.
- `owner` (optional): approval or responsible party.

Exceptions affect evaluation only. Raw metrics and findings remain in the report; an applied exception downgrades the finding to `advisory` and records `status: "applied"` with the matched finding ids. Expired exceptions do not suppress anything and appear with `status: "expired"`; unmatched exceptions appear with `status: "unmatched"`.

## CI

Run `checkcode scan --format json --out report.json` in CI. Advisory mode is safe by default; enable the gate only for metrics the team is ready to enforce. Baseline diffs are covered in [Baselines and diffs](baselines.md).
