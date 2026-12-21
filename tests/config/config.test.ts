import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createDefaultRegistry } from "../../src/analyzers/index.js";
import { analyzerForPath, loadConfig } from "../../src/config/config.js";

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "checkcode-config-"));
  roots.push(root);
  return root;
}

function writeConfig(root: string, content: string): string {
  const path = join(root, "config.yaml");
  writeFileSync(path, content);
  return path;
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("project config", () => {
  it("loads a full policy and applies defaults for omitted fields", () => {
    const root = tempRoot();
    const registry = createDefaultRegistry();
    const config = loadConfig(
      writeConfig(
        root,
        [
          "schemaVersion: 1",
          "include:",
          '  - "src/**"',
          "exclude:",
          '  - "**/*.test.ts"',
          "analyzers:",
          "  typescript:",
          "    include:",
          '      - "frontend/**"',
          "thresholds:",
          "  fileLoc: 100",
          "  functionLoc: 10",
          "  complexity: 5",
          "  dependencyCycle: false",
          "gate:",
          "  enabled: true",
          "  metrics: [fileLoc, complexity]",
        ].join("\n"),
      ),
      registry,
    );

    expect(config).toMatchObject({
      include: ["src/**"],
      exclude: ["**/*.test.ts"],
      thresholds: {
        fileLoc: 100,
        functionLoc: 10,
        complexity: 5,
        dependencyCycle: false,
      },
      gate: { enabled: true, metrics: ["fileLoc", "complexity"] },
    });
    expect(config.analyzers).toEqual([
      { id: "typescript", include: ["frontend/**"] },
    ]);

    const select = analyzerForPath(config, registry);
    expect(select("frontend/app.ts")?.id).toBe("typescript");
    expect(select("backend/app.ts")).toBeUndefined();
  });

  it("uses documented defaults when fields are omitted", () => {
    const root = tempRoot();
    const config = loadConfig(
      writeConfig(root, "schemaVersion: 1\n"),
      createDefaultRegistry(),
    );
    expect(config.include).toEqual(["**/*"]);
    expect(config.exclude).toEqual([]);
    expect(config.analyzers).toEqual([]);
    expect(config.thresholds).toEqual({
      fileLoc: 800,
      functionLoc: 80,
      complexity: 25,
      dependencyCycle: true,
    });
    expect(config.gate).toEqual({
      enabled: false,
      metrics: ["fileLoc", "functionLoc", "complexity", "dependencyCycle"],
    });
  });

  it("reports path-specific configuration errors", () => {
    const root = tempRoot();
    const registry = createDefaultRegistry();
    const cases: Array<[string, RegExp]> = [
      ["thresholds:\n  fileLoc: nope\n", /thresholds\.fileLoc: expected a positive integer/],
      ["analyzers:\n  java: {}\n", /analyzers\.java: unknown analyzer/],
      ["gate:\n  metrics: [loc]\n", /gate\.metrics: unknown metric 'loc'/],
      ["include: src\n", /include: expected an array of non-empty strings/],
      ["schemaVersion: 2\n", /schemaVersion: expected 1/],
      ["- not\n- a mapping\n", /config\.yaml: expected a mapping/],
    ];
    for (const [content, expected] of cases) {
      expect(() => loadConfig(writeConfig(root, content), registry)).toThrow(expected);
    }
  });
});
