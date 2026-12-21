import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface InitResult {
  created: string[];
  skipped: string[];
}

const CONFIG_TEMPLATE = `schemaVersion: 1
include:
  - "**/*"
exclude: []
analyzers:
  typescript:
    include:
      - "**/*"
thresholds:
  fileLoc: 800
  functionLoc: 80
  complexity: 25
  dependencyCycle: true
gate:
  enabled: false
`;

const PRINCIPLES_TEMPLATE = `# CheckCode principles

- Metrics show where to look; they do not prove correctness or quality.
- Prefer changes justified by responsibilities and cohesion, not line counts alone.
- Preserve behavior and public interfaces unless the owner authorizes a change.
- Record trade-offs; sometimes the right decision is not to refactor.
`;

const EXCEPTIONS_TEMPLATE = `# Exceptions affect policy evaluation, not raw measurements.
exceptions: []
`;

const GITIGNORE_TEMPLATE = `reports/
`;

export function initProject(root: string): InitResult {
  const base = join(root, ".checkcode");
  mkdirSync(base, { recursive: true });

  const result: InitResult = { created: [], skipped: [] };
  const files: ReadonlyArray<readonly [string, string]> = [
    ["config.yaml", CONFIG_TEMPLATE],
    ["principles.md", PRINCIPLES_TEMPLATE],
    ["exceptions.yaml", EXCEPTIONS_TEMPLATE],
    [".gitignore", GITIGNORE_TEMPLATE],
  ];

  for (const [name, content] of files) {
    const target = join(base, name);
    const relativePath = `.checkcode/${name}`;
    if (existsSync(target)) {
      result.skipped.push(relativePath);
      continue;
    }
    writeFileSync(target, content, { flag: "wx" });
    result.created.push(relativePath);
  }

  const baselines = join(base, "baselines");
  if (existsSync(baselines)) {
    result.skipped.push(".checkcode/baselines/");
  } else {
    mkdirSync(baselines);
    result.created.push(".checkcode/baselines/");
  }

  return result;
}
