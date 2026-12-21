# CLI commands and options

Every command resolves the project root from `--root <path>` (or the current directory) by finding the nearest directory containing `.checkcode/config.yaml`. Without a config file, the current directory and built-in defaults are used.

## Global options

```text
-V, --version   output the version number
-h, --help      display help for command
```

## Common options

These options are shared by commands that scan source or write results:

- `--root <path>` - start directory for project root resolution
- `--untracked` - include untracked files in Git repositories
- `--exclude <glob>` - exclude a glob; repeatable

## `checkcode init`

Create the CheckCode project policy scaffold: `.checkcode/config.yaml`, `principles.md`, `exceptions.yaml`, `.gitignore`, and `baselines/`. Existing files are skipped instead of overwritten.

```bash
checkcode init [--root <path>]
```

## `checkcode scan`

Analyze source and print or write a structural report.

```bash
checkcode scan [--format <format>] [--out <path>] [--root <path>] [--untracked] [--exclude <glob>]
```

Options:

- `--format <format>` - `both` (default), `json`, `summary`, or `markdown`
- `--out <path>` - write the report to a file instead of stdout
- `--root <path>` - start directory for project root resolution
- `--untracked` - include untracked files in Git repositories
- `--exclude <glob>` - exclude a glob; repeatable

### Output formats

- `both` (default): writes `.checkcode/reports/report.json` and `.checkcode/reports/summary.md`, printing the written paths. With `--out <path>`, the JSON goes to that path and the summary path is derived from it (`.summary.md`).
- `json`: prints the complete machine-readable report to stdout or `--out`.
- `summary`: prints the concise summary Markdown to stdout or `--out`.
- `markdown`: prints the full Markdown report with expanded tables to stdout or `--out`.

By default only files tracked by Git are scanned. Pass `--untracked` to include untracked files.

## `checkcode baseline`

Save and list immutable metric baselines. Baselines are stored under `.checkcode/baselines/<name>/`.

### `checkcode baseline save <name>`

```bash
checkcode baseline save <name> [--root <path>] [--replace] [--untracked] [--exclude <glob>]
```

- `--replace` - replace an existing baseline with the same name (for a rolling branch baseline such as `main`)
- Names allow letters, digits, dot, underscore, and dash, and must start with a letter or digit.
- Saving never overwrites an existing baseline directory unless `--replace` is passed.
- Saving is explicit; scan and diff never create or promote a baseline.
- The scan must be complete; a failed or unreadable file refuses the save with exit code 2.

A baseline bundle contains `snapshot.json`, `summary.md`, `history.json`, and, for later baselines, `diff-from-previous.json` and `diff-from-previous.md`.

### `checkcode baseline list`

```bash
checkcode baseline list [--root <path>]
```

Prints name, creation time, file count, completeness, and the previous baseline for each saved baseline. An empty directory prints `No baselines found.`

## `checkcode diff`

Compare current metrics with a saved baseline.

```bash
checkcode diff --baseline <name> [--format json|markdown] [--out <path>] [--root <path>] [--untracked] [--exclude <glob>]
```

- `--baseline <name>` - required baseline name to compare against
- `--format <format>` - `markdown` (default) or `json`
- `--out <path>` - write the diff to a file instead of stdout

The current source is scanned with the current policy and compared with the selected snapshot: files added/removed, functions added/removed, file and function LOC and complexity deltas, finding changes, cycles added/removed, and coverage changes. A diff refuses to run with exit code 2 when the baseline schema, analyzer version, or configuration fingerprint differs.

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Successful analysis; advisory findings do not fail the command |
| `1` | An enabled gate found a violation |
| `2` | Invalid input, incompatible baseline, analysis failure, or incomplete required analysis |

## Related pages

- [Getting started](/guide/getting-started)
- [Policy and gate](/guide/policy)
- [Baselines and diffs](/guide/baselines)
- [Report schema](/reference/report-schema)
