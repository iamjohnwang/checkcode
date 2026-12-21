# CheckCode

**AI writes the code. Metrics tell you where to look.**

CheckCode is a code metrics tool for software projects. It measures file and function size, cyclomatic complexity, and internal dependency cycles, and tracks them across the project lifecycle through baselines and diffs. It ships as a CLI and as an installable agent skill, so an agent can work from objective metrics when reviewing, refactoring, or optimizing code.

## Status

v0.1.0, pre-release. The npm package (`@oddcraft/checkcode`) is not published yet; install from a checkout. The current adapter analyzes TypeScript/JavaScript only.

## Quickstart

From a checkout:

```bash
npm ci
npm run build
node dist/cli.js --help
# optional: make the checkcode command available
npm link
```

In a project:

```bash
checkcode init                     # create .checkcode policy and baselines/
checkcode scan                     # writes .checkcode/reports/report.json + summary.md
checkcode scan --format summary    # summary Markdown on stdout
checkcode scan --format json       # full JSON on stdout
```

`scan` works without `init` using the built-in defaults; `init` is for customizing policy and creating the baselines directory.

Save and compare baselines:

```bash
checkcode baseline save v0.1.0
# make changes
checkcode diff --baseline v0.1.0
checkcode baseline list

# rolling branch baseline
checkcode baseline save main --replace
```

A baseline bundle contains `snapshot.json`, `summary.md`, `history.json`, and `diff-from-previous.*`. Use `checkcode diff --baseline <name>` for any other comparison.

## Commands

| Command | Purpose |
|---|---|
| `checkcode init` | Create `.checkcode/config.yaml`, `principles.md`, `exceptions.yaml`, `.gitignore`, `baselines/`; never overwrites |
| `checkcode scan [--format both\|json\|summary\|markdown] [--out <path>]` | Analyze source and write/report metrics, findings, coverage; default writes JSON + summary |
| `checkcode baseline save <name> [--replace]` | Save a baseline bundle; `--replace` refreshes a rolling branch baseline |
| `checkcode baseline list` | List saved baselines |
| `checkcode diff --baseline <name> [--format json\|markdown]` | Compare current source with a snapshot |

Shared options include `--root <path>`, `--untracked`, and `--exclude <glob>`.

Exit codes:

- `0` successful analysis (advisory findings do not fail)
- `1` an enabled gate found a violation
- `2` invalid input, incompatible baseline, analysis failure, or incomplete required analysis

## Sample summary

````text
# CheckCode summary

> **Baseline**: current workspace · **Root**: `.` · **Source**: git · **Schema**: 1.0

- Analyzers: typescript@0.1.0

## Scorecard

| Metric | Current | Change | Threshold | Status |
| --- | --- | --- | --- | --- |
| Circular dependencies | 0 | - | 0 (hard) | 🟢 ok |
| Max function complexity | 25 | - | 25 | 🔴 hotspot |
| Functions CC >= 25 | 1 | - | - | 🟡 watch |
| Max file LOC | 734 | - | 800 | 🟡 watch |
| Files > 800 LOC | 0 | - | - | 🟢 ok |
| Files / total LOC | 52 / 6489 | - | - | ℹ️ info |

## Top files

| # | File | LOC | Max CC | Heat | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | `src/core/markdown.ts` | 734 | 22 | `████████████████` | 🟡 watch |
| 2 | `src/baseline/diff.ts` | 370 | 25 | `████████░░░░░░░░` | 🟢 ok |
| 3 | `src/analyzers/typescript.ts` | 367 | 13 | `████████░░░░░░░░` | 🟢 ok |
| 4 | `src/core/discovery.ts` | 262 | 16 | `██████░░░░░░░░░░` | 🟢 ok |
| 5 | `tests/cli/baseline.test.ts` | 248 | 2 | `█████░░░░░░░░░░░` | 🟢 ok |

## Top functions

| Function | Location | CC | LOC | Heat | Status |
| --- | --- | --- | --- | --- | --- |
| `buildDiff` | `src/baseline/diff.ts:169` | 25 | 180 | `████████████████` | 🔴 hotspot |
| `renderSummaryMarkdown` | `src/core/markdown.ts:522` | 22 | 213 | `██████████████░░` | 🟡 watch |
| `renderMarkdown` | `src/core/markdown.ts:278` | 19 | 242 | `████████████░░░░` | 🟢 ok |
| `discoverFiles` | `src/core/discovery.ts:165` | 16 | 98 | `██████████░░░░░░` | 🟢 ok |
| `registerScanCommand.<anonymous>` | `src/commands/scan.ts:41` | 15 | 84 | `██████████░░░░░░` | 🟢 ok |

## Findings

Findings: 23 advisory, 0 gate.

| Severity | Metric | Path | Value | Threshold |
| --- | --- | --- | --- | --- |
| 🟡 advisory | functionLoc | `src/baseline/diff-markdown.ts` | 101 | 80 |
| 🟡 advisory | complexity | `src/baseline/diff.ts` | 25 | 25 |
| 🟡 advisory | functionLoc | `src/baseline/diff.ts` | 180 | 80 |
| 🟡 advisory | functionLoc | `src/baseline/save.ts` | 169 | 80 |
| 🟡 advisory | functionLoc | `src/commands/scan.ts` | 98 | 80 |

... and 18 more.

## Coverage

| Selected | Analyzed | Unsupported | Failed | Complete |
| --- | --- | --- | --- | --- |
| 52 | 52 | 0 | 0 | yes |

> Full report: run `checkcode scan --format json`.

> Metrics are diagnostic signals, not proof of correctness or quality.
````

JSON remains the complete machine-readable record. The default summary includes the scorecard, Top files/functions, findings, and coverage; when baselines exist it also adds historical baselines, a Mermaid trend, and a Biggest changes section. Use `checkcode scan --format markdown` for the full Markdown report with expanded tables.

## Supported languages

| Language | v0.1 |
|---|---|
| TypeScript, JavaScript (`.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`) | Analyzed |
| Java, Python, Go, Rust, C/C++, C#, Kotlin, Swift, PHP, Ruby, Scala, Dart, Vue, Svelte, and other recognized source files | Reported as uncovered; never counted as zero |

Files without a recognized source extension (Markdown, JSON, lockfiles, and so on) are ignored. A monorepo can map analyzers to paths in `config.yaml`.

## Policy

Thresholds are advisory by default. A gate is opt-in.

```yaml
schemaVersion: 1
exclude:
  - "vendor/**"
thresholds:
  fileLoc: 800
  functionLoc: 80
  complexity: 25
  dependencyCycle: true
gate:
  enabled: false
```

See [Project policy](docs/guide/policy.md) for exceptions, per-path analyzer mapping, and gate semantics.

## CI

[CI recipes](docs/guide/ci.md) provide GitHub Actions (primary) and GitLab CI examples: scan artifacts, pull-request diffs against a main baseline, opt-in gates, and explicit baseline promotion.

## Agent skill

`skills/` contains a staged skill suite: `checkcode` (router), `checkcode-check` (measure), `checkcode-suggest` (diagnose and write `.checkcode/refactor/*.md`), and `checkcode-apply` (implement an approved plan and verify). See [Agent skills](docs/guide/agent-skills.md) for installation.

## Documentation

Start with the [documentation index](docs/index.md).

- [Getting started](docs/guide/getting-started.md)
- [CLI commands](docs/reference/cli.md)
- [Policy and gate](docs/guide/policy.md)
- [Baselines and diffs](docs/guide/baselines.md)
- [Agent skills](docs/guide/agent-skills.md)
- [CI recipes](docs/guide/ci.md)
- [Troubleshooting](docs/guide/troubleshooting.md)
- [Philosophy and limits](docs/concepts/philosophy.md)
- [Metric definitions](docs/concepts/metrics.md)
- [Supported languages](docs/concepts/languages.md)
- [Report schema](docs/reference/report-schema.md)
- [Analyzer adapter contract](docs/reference/analyzers.md)
- [Architecture](docs/internals/architecture.md)

## Development

```bash
npm ci
npm test        # builds, then runs Vitest
npm run build
npm run selfcheck   # build, then scan this repository with the project policy
```

Project commands and conventions are documented in `AGENTS.md`.

## Community

- [Contributing](CONTRIBUTING.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Security policy](SECURITY.md)
- [Changelog](CHANGELOG.md)

## License

MIT. See `LICENSE`.
