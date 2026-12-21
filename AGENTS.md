# AGENTS.md

## Project

CheckCode is a code metrics tool with a CLI and an installable agent skill. It measures structural metrics across the project lifecycle and gives agents objective signals for review, refactoring, and optimization.

## Commands

- `npm ci` - install dependencies from the lockfile
- `npm run build` - compile TypeScript to `dist/` and write `dist/build-info.json`
- `npm test` - run the Vitest suite
- `npm run selfcheck` - build and run CheckCode on this repository
- `node dist/cli.js --help` - run the built CLI

## Conventions

- Node.js >= 20, ESM, TypeScript strict mode.
- Machine-readable output goes to stdout as a single JSON document with no decoration.
- Do not call an LLM or any network service at runtime.
- Keep metric definitions pinned by fixtures; bump the analyzer version when definitions change.
- Behavior changes should update tests and user-facing documentation.
