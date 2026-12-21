# Contributing to CheckCode

Thanks for your interest in improving CheckCode. This project is a CLI and agent skill suite that measures structural metrics for TypeScript and JavaScript projects.

## Development setup

Requirements:

- Node.js 20 or newer
- Git

Install dependencies and verify the repository:

```bash
npm ci
npm run build
npm test
npm run selfcheck
```

`npm test` builds the project first and runs the Vitest suite. `npm run selfcheck` builds and scans this repository with its own policy.

## Project conventions

- Write ESM TypeScript in strict mode and keep changes consistent with the surrounding code.
- Machine-readable output goes to stdout as a single JSON document with no decoration.
- Do not call an LLM or any network service at runtime.
- Metric definitions are pinned by fixtures. If a definition changes, update its fixtures and bump the analyzer version.
- Keep generated files out of commits: `dist/`, `node_modules/`, `.tmp/`, and `.checkcode/reports/` are ignored.
- Use the CheckCode CLI (`checkcode scan`, `checkcode baseline save`, `checkcode diff`) to regenerate reports and baselines rather than editing generated artifacts by hand.

## Behavior changes

For larger behavior changes, open an issue first to discuss the design and scope. Add tests for new or changed behavior and update relevant docs (README, `docs/`, etc.) when user-facing behavior changes.

Small documentation fixes, typo corrections, and tests can be sent directly as a pull request.

## Commits and pull requests

- Use [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`.
- Keep one logical change per pull request. Small fixes can be sent directly as a PR; larger features or architectural changes should start with an issue.
- Before opening a PR, run `npm test` and `npm run selfcheck` when outputs or policies are affected.
- Fill in the pull request template, including what you changed and how you verified it.
- Do not include secrets, tokens, or private data in issues, commits, or test fixtures.

## Reporting security issues

Please do not open a public issue for security vulnerabilities. See [SECURITY.md](SECURITY.md) for the private reporting process.

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE). No separate contributor license agreement is required.
