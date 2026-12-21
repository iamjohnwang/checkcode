import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildDiff, relativeDelta } from "../../src/baseline/diff.js";
import { createSnapshot } from "../../src/baseline/snapshot.js";
import type { ProjectConfig } from "../../src/config/config.js";
import { scanProject } from "../../src/core/scan.js";

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "checkcode-diff-"));
  roots.push(root);
  return root;
}

function write(root: string, relativePath: string, content: string): void {
  const target = join(root, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function config(overrides: Partial<ProjectConfig["thresholds"]> = {}): ProjectConfig {
  return {
    schemaVersion: 1,
    include: ["**/*"],
    exclude: [],
    analyzers: [],
    thresholds: {
      fileLoc: 1000,
      functionLoc: 1000,
      complexity: 25,
      dependencyCycle: false,
      ...overrides,
    },
    gate: { enabled: false, metrics: ["fileLoc", "functionLoc", "complexity", "dependencyCycle"] },
  };
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("baseline diff", () => {
  it("classifies new and worsening findings and metric changes", () => {
    const root = tempRoot();
    write(
      root,
      "src/a.ts",
      "export function a() {\n  return 1;\n}\n",
    );
    const baselineReport = scanProject({ root, config: config() }).report;
    const snapshot = createSnapshot(baselineReport, config(), null);
    write(
      root,
      "src/a.ts",
      [
        "export function a() {",
        "  if (true) {",
        "    return 1;",
        "  }",
        "  return 0;",
        "}",
        "export function b() {",
        "  return 2;",
        "}",
        "",
      ].join("\n"),
    );
    const current = scanProject({ root, config: config() }).report;
    const diff = buildDiff(snapshot, current, {
      baselineName: "v0.1.0",
      config: config({ fileLoc: 2, functionLoc: 2, complexity: 2 }),
      currentGit: null,
      now: new Date("2026-12-12T00:00:00Z"),
    });

    expect(diff.summary.functionsAdded).toBe(1);
    expect(diff.summary.findingsNew).toBeGreaterThan(0);
    expect(diff.summary.findingsWorsening).toBeGreaterThan(0);
    expect(diff.metrics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          metric: "fileLoc",
          direction: "worsened",
          before: 3,
          after: 9,
        }),
        expect.objectContaining({
          metric: "complexity",
          function: "a",
          before: 1,
          after: 2,
        }),
      ]),
    );
  });

  it("reports resolved findings and no invalid relative delta from zero", () => {
    const root = tempRoot();
    write(
      root,
      "src/a.ts",
      "export function a(x: number) {\n  if (x) return 1;\n  return 0;\n}\n",
    );
    const baselineSnapshot = createSnapshot(
      scanProject({ root, config: config() }).report,
      config(),
      null,
    );
    write(root, "src/a.ts", "export function a() {\n  return 0;\n}\n");
    const current = scanProject({ root, config: config() }).report;
    const diff = buildDiff(baselineSnapshot, current, {
      baselineName: "v0.1.0",
      config: config({ complexity: 2 }),
      currentGit: null,
      now: new Date("2026-12-12T00:00:00Z"),
    });

    expect(diff.summary.findingsResolved).toBe(1);
    expect(diff.findings.resolved[0]).toMatchObject({
      metric: "complexity",
      beforeValue: 2,
      afterValue: null,
    });
    expect(relativeDelta(0, 5)).toBeNull();
    expect(relativeDelta(10, 15)).toBe(0.5);
  });

  it("matches moved functions by identity and reports renames as add/remove", () => {
    const root = tempRoot();
    write(root, "src/a.ts", "export function a() {\n  return 1;\n}\n");
    const snapshot = createSnapshot(scanProject({ root }).report, config(), null);
    write(root, "src/a.ts", "\n\nexport function a() {\n  return 1;\n}\n");
    const moved = buildDiff(snapshot, scanProject({ root }).report, {
      baselineName: "v0.1.0",
      config: config(),
      currentGit: null,
    });
    expect(moved.summary.functionsAdded).toBe(0);
    expect(moved.summary.functionsRemoved).toBe(0);
    expect(moved.files.added).toEqual([]);
    expect(moved.files.removed).toEqual([]);

    rmSync(join(root, "src/a.ts"));
    write(root, "src/b.ts", "export function a() {\n  return 1;\n}\n");
    const renamed = buildDiff(snapshot, scanProject({ root }).report, {
      baselineName: "v0.1.0",
      config: config(),
      currentGit: null,
    });
    expect(renamed.files.added).toEqual(["src/b.ts"]);
    expect(renamed.files.removed).toEqual(["src/a.ts"]);
    expect(renamed.summary.functionsAdded).toBe(1);
    expect(renamed.summary.functionsRemoved).toBe(1);
  });

  it("refuses incompatible configurations", () => {
    const root = tempRoot();
    const snapshot = createSnapshot(
      scanProject({ root }).report,
      config(),
      null,
    );
    const current = scanProject({ root }).report;
    expect(() =>
      buildDiff(snapshot, current, {
        baselineName: "v0.1.0",
        config: { ...config(), include: ["src/**"] },
        currentGit: null,
      }),
    ).toThrow(/incompatible/);
  });
});
