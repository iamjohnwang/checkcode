# Changelog

All notable changes to CheckCode are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.1] - 2026-12-22

### Changed

- Updated README and installation documentation for the published npm package and refreshed the project description/docs home.

## [0.1.0] - 2026-12-21

### Added

- Initial public release of CheckCode: deterministic static metrics for TypeScript and JavaScript, including file and function size, cyclomatic complexity, and internal dependency cycles.
- `checkcode init`, `checkcode scan`, `checkcode baseline save|list`, and `checkcode diff` commands with JSON, summary Markdown, and full Markdown reports.
- Project policy with thresholds, exclusions, per-path analyzer mapping, exceptions, and an opt-in CI gate.
- Immutable baseline bundles, rolling baselines, baseline diffs, and coverage/failure reporting.
- Staged agent skill suite: `checkcode`, `checkcode-check`, `checkcode-suggest`, `checkcode-apply`, and the deprecated `checkcode-review` alias.
- Community files, GitHub issue/PR templates, VitePress documentation site, and MIT license.
