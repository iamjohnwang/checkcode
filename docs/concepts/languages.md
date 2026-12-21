# Supported languages and coverage

CheckCode has a language-neutral scan core and registers analyzer adapters explicitly. Coverage is always reported explicitly: a file in a recognized source language without an adapter is marked as unsupported or uncovered, never counted as zero metrics.

## Current adapter

The v0.1 release includes one adapter for TypeScript and JavaScript.

| Language | Extensions | Status |
| --- | --- | --- |
| TypeScript, JavaScript | `.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs` | Analyzed |
| Other recognized source languages (Java, Python, Go, Rust, C/C++, C#, Kotlin, Swift, PHP, Ruby, Scala, Dart, Vue, Svelte, and others) | - | Reported as uncovered; never counted as zero |
| Files without a recognized source extension (Markdown, JSON, lockfiles, and so on) | - | Ignored |

## Coverage fields

Reports include a coverage section with counts for selected, analyzed, unsupported, and failed files, plus whether analysis was complete. A failed or unreadable file makes the analysis incomplete and exits with code 2.

## Monorepos and path mapping

A monorepo can map analyzers to paths under `analyzers` in `.checkcode/config.yaml`. Use `include` and `exclude` to scope analysis, and map analyzer adapters per path when different parts of the repository need different handling. Unsupported languages appear under `skipped.unsupported` and do not fail advisory scans.

See [Policy and gate](/guide/policy) for configuration details and [Analyzer adapter contract](/reference/analyzers) for how adapters are implemented.
