# Getting started

CheckCode analyzes a repository and produces structural metrics, findings, and coverage information. This page walks through the first scan and a baseline comparison.

## Requirements

- Node.js 20 or newer
- Git for repositories that use `--untracked` or Git-aware snapshots

## Install

Install globally from npm:

```bash
npm install -g @oddcraft/checkcode
```

Or run without a global install:

```bash
npx @oddcraft/checkcode --help
```

The global command is `checkcode`.

From a checkout (for development):

```bash
git clone https://github.com/iamjohnwang/checkcode.git
cd checkcode
npm ci
npm run build
npm link
```

## Initialize a project

Create the project policy scaffold in a repository:

```bash
checkcode init
```

This writes `.checkcode/config.yaml`, `principles.md`, `exceptions.yaml`, `.gitignore`, and `baselines/`. Existing files are skipped, never overwritten. `init` is optional: `scan`, `baseline`, and `diff` use built-in defaults when no config exists.

## Run a scan

```bash
checkcode scan
```

The default `--format both` writes:

- `.checkcode/reports/report.json` - the complete machine-readable report
- `.checkcode/reports/summary.md` - a concise human-readable summary

Other output formats print to stdout, or to `--out <path>`:

```bash
checkcode scan --format summary
checkcode scan --format json
checkcode scan --format markdown
checkcode scan --format json --out report.json
```

By default CheckCode reads files tracked by Git. Pass `--untracked` to include untracked files in a Git repository, or stage new files first.

## Read the report

The summary and Markdown report include:

- **Scorecard**: circular dependencies, max function complexity, functions at or above the complexity threshold, max file LOC, files over the file LOC threshold, and total file LOC.
- **Historical baselines and trend**: baseline history and a Mermaid trend chart when baselines exist.
- **Biggest changes**: the largest file and function deltas versus the previous baseline.
- **Top files and functions**: heat bars and threshold status for the largest hotspots.
- **Findings**: advisory findings and any enabled gate violations.
- **Coverage**: selected, analyzed, unsupported, and failed files, plus completeness.

Thresholds are advisory by default. An enabled gate can make violations exit with code 1.

## Save and compare baselines

```bash
checkcode baseline save v0.1.0
# Make changes
checkcode baseline list
checkcode diff --baseline v0.1.0
```

For a rolling branch baseline, refresh an existing name with `--replace`:

```bash
checkcode baseline save main --replace
```

A baseline bundle contains `snapshot.json`, `summary.md`, `history.json`, and `diff-from-previous.json` / `diff-from-previous.md`. Use `checkcode diff --baseline <name>` for any other comparison. See [Baselines and diffs](/guide/baselines) for the full layout and compatibility rules.

## Use with an agent

Copy the skill folders from `skills/checkcode*` into your agent's project skill directory. The staged flow is `checkcode-check` (measure), `checkcode-suggest` (diagnose and write a plan), and `checkcode-apply` (implement an approved plan and verify). See [Agent skills](/guide/agent-skills).

## Next steps

- [CLI commands](/reference/cli): every command, option, output format, and exit code.
- [Policy and gate](/guide/policy): thresholds, exclusions, exceptions, and gate semantics.
- [Troubleshooting](/guide/troubleshooting): common questions and failure modes.
