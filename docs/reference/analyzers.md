# Analyzer adapter contract

The scan core is language-neutral. An adapter declares what it can analyze and returns a normalized file analysis; the core owns discovery, aggregation, cycles, baselines, diffs, and reports.

## Interface

See `src/analyzers/types.ts`.

- `id`: stable adapter identifier (for example `typescript`).
- `version`: adapter version; bump it when metric or resolution rules change.
- `languages`: language names reported in output.
- `extensions`: file extensions the adapter claims.
- `coverageNote`: short human-readable coverage statement.
- `supports(path)`: whether the adapter claims the path.
- `languageFor(path)`: language name for a claimed path, or `null`.
- `analyze(input, context)`: returns a `FileAnalysis` with file metrics, dependency edges, and issues.

`context.root` is the absolute analyzed root and is used for internal/external edge classification. Input text is provided by the core; adapters do not read files themselves.

## Registration

Adapters are registered statically in `src/analyzers/index.ts`. Duplicate ids are rejected. CheckCode currently registers only `createTypescriptAnalyzer()`; there is no dynamic plugin loading.

Paths without a registered adapter are classified as unsupported when their extension is a known source language; other files (Markdown, JSON, lockfiles) are ignored by discovery. Unsupported files are counted and reported, never measured as zero.

## Adding a language

1. Implement `Analyzer` in `src/analyzers/<language>.ts` with metadata, metrics, and dependency extraction.
2. Add contract tests for citation of function kinds, complexity rules, and edge resolution.
3. Register the adapter in `createDefaultRegistry`.
4. Document language-specific rules and limitations in this file and [Metric definitions](../concepts/metrics.md).
5. Bump the adapter version when definitions change, and keep report/baseline schemas unchanged.

A later adapter must reuse the same `FileAnalysis` shape so reports, baselines, and policy remain language-neutral.
