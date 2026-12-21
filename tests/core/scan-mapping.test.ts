import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { AnalyzerRegistry } from "../../src/analyzers/registry.js";
import type { Analyzer, FileAnalysis, SourceInput } from "../../src/analyzers/types.js";
import type { ProjectConfig } from "../../src/config/config.js";
import { scanProject } from "../../src/core/scan.js";

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "checkcode-scan-mapping-"));
  roots.push(root);
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

function fakeAnalyzer(): Analyzer {
  return {
    id: "fake",
    version: "0.0.0",
    languages: ["fake"],
    extensions: [".fake"],
    coverageNote: "test adapter",
    supports: (path) => path.endsWith(".fake"),
    languageFor: (path) => (path.endsWith(".fake") ? "fake" : null),
    analyze: (input: SourceInput): FileAnalysis => ({
      file: {
        path: input.relativePath,
        language: "fake",
        physicalLoc: 1,
        functions: [],
      },
      edges: [],
      issues: [],
    }),
  };
}

function config(): ProjectConfig {
  return {
    schemaVersion: 1,
    include: ["**/*"],
    exclude: [],
    analyzers: [{ id: "fake", include: ["**/*.fake"] }],
    thresholds: {
      fileLoc: 800,
      functionLoc: 80,
      complexity: 25,
      dependencyCycle: true,
    },
    gate: {
      enabled: false,
      metrics: ["fileLoc", "functionLoc", "complexity", "dependencyCycle"],
    },
  };
}

describe("scan analyzer mapping", () => {
  it("uses the adapter selected by the per-path config mapping", () => {
    const root = tempRoot();
    mkdirSync(join(root, "src"), { recursive: true });
    writeFileSync(join(root, "src/app.fake"), "not real source\n");

    const registry = new AnalyzerRegistry();
    registry.register(fakeAnalyzer());

    const outcome = scanProject({ root, registry, config: config() });

    expect(outcome.report.summary.files).toBe(1);
    expect(outcome.report.files[0]?.language).toBe("fake");
    expect(outcome.report.coverage.unsupportedFiles).toBe(0);
  });
});
