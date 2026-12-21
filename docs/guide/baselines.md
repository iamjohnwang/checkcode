# Baselines and diffs

A baseline is a named, immutable **bundle** of artifacts. The bundle records a snapshot, a human-readable summary, the inferred version order, and a comparison against the previous baseline.

## Layout

```text
.checkcode/baselines/<name>/
  snapshot.json              # canonical, immutable snapshot
  summary.md                 # human-readable summary at save time
  history.json               # inferred order of all baselines
  diff-from-previous.json    # diff: previous baseline -> this baseline
  diff-from-previous.md
```

The first baseline has only `snapshot.json`, `summary.md`, and `history.json`. Every later baseline stores a diff against the previous baseline. Use `checkcode diff --baseline <name>` for any other comparison.

`snapshot.json` is the source of truth. `summary.md` is a concise human summary with a scorecard, historical baselines, a Mermaid trend when history is available, a Biggest changes section, Top files/functions with heat bars, findings, and coverage. The full Markdown report is not stored in the baseline; generate it on demand with `checkcode scan --format markdown`. `history.json` and the diffs are derived at save time and can be regenerated from the snapshots and the current policy.

Legacy `baselines/<name>.json` files are not read by current versions. Re-save a baseline to create the directory form. Baselines saved before the summary layout may contain `report.md`; new saves write `summary.md`.

## Snapshot schema v1

`snapshot.json` has two sections:

- `meta`: tool and analyzer versions, creation time, source mode, Git branch/commit/dirty state when available, coverage, findings at save time, and the inferred `previous` baseline name.
- `comparable`: the configuration fingerprint, per-file physical LOC, full function records, dependency cycles, and issues.

Function identity is the stable `identifier` (qualified name plus duplicate suffix), never a line range. Paths are relative and POSIX-normalized. Arrays are sorted, so unchanged source serializes identically. Volatile metadata stays in `meta` and is ignored by comparisons.

The configuration fingerprint covers analysis scope: `include`, `exclude`, and analyzer path mappings. Threshold and gate changes do not invalidate a baseline because they change evaluation, not measurement.

## Inferred history

There is no `--parent` option. When a baseline is saved:

1. Existing baselines are sorted by `meta.createdAt` ascending, with name as a tie-breaker.
2. The newest before the new baseline is the **previous**.
3. It is written to `snapshot.json`, and the full ordered list is written to `history.json`.

`history.json` looks like:

```json
{
  "schemaVersion": "1.0",
  "baseline": "v0.1.3",
  "order": [
    { "name": "v0.1.0", "createdAt": "..." },
    { "name": "v0.1.1", "createdAt": "..." },
    { "name": "v0.1.2", "createdAt": "..." },
    { "name": "v0.1.3", "createdAt": "..." }
  ],
  "previous": "v0.1.2"
}
```

## Rolling and milestone baselines

Use two naming patterns:

- **Rolling**: the branch baseline, for example `main`. Refresh it with `checkcode baseline save main --replace`.
- **Milestone**: a release name, for example `v0.1.0`. Save without `--replace`; it is never overwritten.

`snapshot.json` records the Git branch, commit, and dirty state, so the name does not have to encode them.

## Saving

```bash
checkcode baseline save v0.1.0
checkcode baseline save main --replace
```

- Saving runs one full scan of the current working tree; it does not reuse an earlier report.
- The scan must be complete; a failed or unreadable file refuses the save with exit code 2.
- Names allow letters, digits, dot, underscore and dash, and must start with a letter or digit.
- Saving never overwrites an existing baseline directory unless `--replace` is passed. Use `--replace` for a rolling branch baseline such as `main`; use a version name without `--replace` for a milestone.
- Saving is explicit; scan and diff never create or promote a baseline.
- `summary.md` is rendered from the same report used for the snapshot.
- `diff-from-previous.*` compares this baseline with the newest earlier baseline.
- The first baseline has no diff artifacts. Use `checkcode diff --baseline <name>` for any other comparison.

If the previous baseline is incompatible (schema, analyzer version, or configuration fingerprint), the new baseline is still saved, but `diff-from-previous.*` contains `compatible: false` and an explanation instead of a misleading comparison.

## Listing

```bash
checkcode baseline list
```

Prints name, creation time, file count, completeness, and previous. An empty directory prints `No baselines found.`

## Diffing

```bash
checkcode diff --baseline v0.1.0 --format markdown
checkcode diff --baseline v0.1.1 --format json --out diff.json
```

The current source is scanned with the current policy, then compared with the selected baseline snapshot:

- files added and removed;
- functions added and removed, matched by identifier so moved code is not a rename;
- file LOC, function LOC and complexity deltas, with absolute and relative values;
- findings classified as new, resolved, worsening or improving;
- cycles added and removed;
- coverage changes and completeness.

A relative delta is omitted when the baseline value is zero; the absolute delta is still reported.

## Compatibility

A diff refuses to run, with exit code 2, when the baseline schema, analyzer versions, or configuration fingerprint differ. This prevents a changed metric definition or source scope from appearing as an improvement. Threshold changes remain compatible.

## Known limitations

- Renamed files appear as an addition and a removal.
- Renamed functions are reported as removed and added.
- Line moves do not affect function identity.
- Baselines record raw metrics and the findings at save time; diff findings are recomputed with the current policy so threshold changes are visible.
- Milestone baseline directories are immutable; rolling baselines use `--replace` and are expected to change.
- History order is inferred from local `createdAt` timestamps. Clock changes or copied baselines can reorder history; use names that make the intended order clear.

## CI workflow

- On merge requests, compare against the baseline on the main branch.
- Save a new baseline in a separate, explicit job after merge; never auto-promote from a scan or diff.
- Keep `.checkcode/baselines/main/` reviewable in version control.
