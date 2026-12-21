# CI recipes

CheckCode is designed to run in any CI system: no prompts, explicit inputs, JSON output, and documented exit codes. GitHub Actions is the primary example; a GitLab CI example follows.

## Principles

- Run `checkcode scan` on every change and upload the JSON report as an artifact.
- Compare merge requests against the baseline on the main branch with `checkcode diff --baseline main`.
- Keep the gate opt-in. Advisory findings do not fail a pipeline.
- Never promote a baseline from a scan or diff. Baseline promotion is a separate, explicit job.
- A scanner failure exits 2 and is not hidden by gate logic.

## Baseline layout

Commit the `.checkcode/baselines/main/` directory to the repository. Merge requests compare against it; after merge a dedicated job may save a new baseline and commit it with review.

## GitHub Actions

`.github/workflows/checkcode.yml`:

```yaml
name: checkcode
on:
  pull_request:
  push:
    branches: [main]

jobs:
  analyze:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm install --no-save @oddcraft/checkcode
      - run: npx checkcode scan --format json --out checkcode-report.json
      - name: Diff against main baseline
        if: ${{ hashFiles('.checkcode/baselines/main/snapshot.json') != '' }}
        run: npx checkcode diff --baseline main --format markdown --out checkcode-diff.md
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: checkcode-report
          path: |
            checkcode-report.json
            checkcode-diff.md
```

Promote a baseline in a separate reviewed workflow or locally after merge:

```bash
checkcode baseline save main --replace
git add .checkcode/baselines/main
git commit -m "chore: update CheckCode baseline"
```

## GitLab CI

`.gitlab-ci.yml`:

```yaml
stages:
  - check

checkcode:
  stage: check
  image: node:22
  before_script:
    - npm ci
    - npm install --no-save @oddcraft/checkcode
  script:
    - npx checkcode scan --format json --out checkcode-report.json
    - |
      if [ -f .checkcode/baselines/main/snapshot.json ]; then
        npx checkcode diff --baseline main --format markdown --out checkcode-diff.md
      else
        echo "No main baseline yet; skipping diff"
      fi
  artifacts:
    when: always
    paths:
      - checkcode-report.json
      - checkcode-diff.md
```

The gate is controlled by `.checkcode/config.yaml`, not by the pipeline. With `gate.enabled: true`, a violation exits 1 and the job fails.

To promote a baseline after merge, run a separate manual job:

```yaml
baseline:main:
  stage: check
  image: node:22
  rules:
    - if: $CI_COMMIT_BRANCH == "main"
      when: manual
  before_script:
    - npm ci
    - npm install --no-save @oddcraft/checkcode
  script:
    - npx checkcode baseline save main --replace
    - git add .checkcode/baselines/main
    - git commit -m "chore: update CheckCode baseline"
    - git push "https://oauth2:${GITLAB_TOKEN}@${CI_SERVER_HOST}/${CI_PROJECT_PATH}.git" HEAD:${CI_COMMIT_BRANCH}
```

Use a protected variable such as `GITLAB_TOKEN` with minimal write scope. Add review requirements before enabling the push job.

For a Node/TypeScript monorepo, also run `npm ci && npm run build` if the scan needs built artifacts; CheckCode analyzes source files and does not require a build.

## Monorepos

- Use `include`/`exclude` to scope source.
- Map analyzers per path under `analyzers` in `config.yaml`.
- Unsupported languages appear under `skipped.unsupported`; they do not fail advisory scans.

See [Policy and gate](policy.md) and [Baselines and diffs](baselines.md) for the full semantics.
