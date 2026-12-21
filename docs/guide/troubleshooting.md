# Troubleshooting and FAQ

## A newly created file is missing from the report

By default CheckCode scans files tracked by Git. New files that have not been staged are skipped. Stage them with `git add`, or run the command with `--untracked`:

```bash
checkcode scan --untracked
```

Files without a recognized source extension (Markdown, JSON, lockfiles, and so on) are ignored.

## A language appears as uncovered

CheckCode reports files in recognized source languages without an analyzer as uncovered instead of counting them as zero. The current adapter analyzes TypeScript and JavaScript only. See [Supported languages and coverage](/concepts/languages).

## The gate does not fail on a finding

Thresholds are advisory by default and `gate.enabled` is `false`. Turn on the gate in `.checkcode/config.yaml` if you want threshold violations to exit with code 1. See [Policy and gate](/guide/policy).

## What do the exit codes mean?

- `0` - analysis succeeded; advisory findings do not fail the command
- `1` - an enabled gate found a violation
- `2` - invalid input, incompatible baseline, analysis failure, or incomplete required analysis

## Could not compare against a baseline

`checkcode diff` exits 2 when the baseline schema, analyzer version, or configuration fingerprint differs from the current scan. Re-save the baseline with the current setup. Threshold and gate changes do not invalidate a baseline. See [Baselines and diffs](/guide/baselines).

## Saving a baseline says it already exists

Existing baseline directories are never overwritten by default. Use a new milestone name, or pass `--replace` for a rolling baseline such as `main`:

```bash
checkcode baseline save main --replace
```

## Where are reports and configuration stored?

- Configuration: `.checkcode/config.yaml` and optional `.checkcode/exceptions.yaml`
- Default scan output: `.checkcode/reports/report.json` and `.checkcode/reports/summary.md`
- Baselines: `.checkcode/baselines/<name>/`

`checkcode init` creates these locations and a `.checkcode/.gitignore` that ignores generated reports.

## Where does CheckCode look for the project root?

Commands resolve the project root from `--root` (or the current directory) by finding the nearest directory containing `.checkcode/config.yaml`. Without a config file, the current directory and built-in defaults are used.

## Which Node.js version is required?

Node.js 20 or newer.
