# Report interpretation

## Top level

- `schemaVersion` identifies the report contract.
- `project.root` and `project.source` state what was scanned and how files were selected.
- `analyzers` lists adapter ids, versions, languages, extensions, and coverage notes.
- `coverage` counts selected, analyzed, unsupported, failed, excluded, test, generated, and vendor files. `complete` is true only when no read or parse failure occurred.
- `findings` contains policy results with `metric`, `value`, `threshold`, and `severity`.
- `exceptions` reports applied, expired, and unmatched policy exceptions.
- `issues` contains parse, read, and unresolved-import problems.
- `skipped` lists excluded files, unsupported-language files, and skipped directories.

## Misreadings to avoid

- **Zero findings with incomplete coverage is not a clean bill of health.** Check `coverage.complete` and `issues` first.
- **Advisory is not passed.** Advisory findings are signals that no gate enforces.
- **A metric reduction is not correctness.** Tests and behavior review establish that.
- **Unsupported languages are not zero-metric source.** They are uncovered input.
- **Complexity is language-defined.** Read the adapter coverage note and `docs/metrics.md` before comparing across versions.
- **Line numbers are evidence, not identity.** Baselines match functions by `identifier`.

## Diff output

- `files.added` / `files.removed` include renames as add/remove in v0.1.
- `functions.added` / `functions.removed` use stable identifiers; line moves are not add/remove.
- `findings.new`, `resolved`, `worsening`, and `improving` compare the current policy against the baseline.
- `metrics` lists file and function deltas with absolute and relative values.
- `summary.coverageChanged` means the comparison covers a different set of files; treat deltas with caution.
- Incompatible schema, analyzer, or configuration inputs cause exit code 2 instead of a misleading diff.

## Confidence

State coverage and unresolved issues before making recommendations. When evidence is partial, propose investigation or characterization tests rather than a refactor.
