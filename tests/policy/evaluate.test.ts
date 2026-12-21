import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { ProjectConfig } from "../../src/config/config.js";
import { scanProject } from "../../src/core/scan.js";
import { evaluatePolicy } from "../../src/policy/evaluate.js";

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "checkcode-policy-"));
  roots.push(root);
  return root;
}

function write(root: string, relativePath: string, content: string): void {
  const target = join(root, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function config(overrides: {
  fileLoc?: number;
  functionLoc?: number;
  complexity?: number;
  dependencyCycle?: boolean;
  gateEnabled?: boolean;
  gateMetrics?: ProjectConfig["gate"]["metrics"];
} = {}): ProjectConfig {
  return {
    schemaVersion: 1,
    include: ["**/*"],
    exclude: [],
    analyzers: [],
    thresholds: {
      fileLoc: overrides.fileLoc ?? 800,
      functionLoc: overrides.functionLoc ?? 80,
      complexity: overrides.complexity ?? 25,
      dependencyCycle: overrides.dependencyCycle ?? true,
    },
    gate: {
      enabled: overrides.gateEnabled ?? false,
      metrics: overrides.gateMetrics ?? [
        "fileLoc",
        "functionLoc",
        "complexity",
        "dependencyCycle",
      ],
    },
  };
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("policy evaluation", () => {
  it("keeps threshold findings advisory by default", () => {
    const root = tempRoot();
    write(root, "src/a.ts", "export function a() {\n  return 1;\n}\n");
    const outcome = scanProject({ root });
    const evaluation = evaluatePolicy(
      outcome.report,
      config({ fileLoc: 2, functionLoc: 2 }),
    );

    expect(evaluation.gateViolations).toBe(0);
    expect(evaluation.report.findings.map((finding) => finding.metric)).toEqual([
      "fileLoc",
      "functionLoc",
    ]);
    expect(evaluation.report.findings.every((finding) => finding.severity === "advisory")).toBe(
      true,
    );
  });

  it("turns gated metrics into gate findings", () => {
    const root = tempRoot();
    write(root, "src/a.ts", "export function a() {\n  return 1;\n}\n");
    const outcome = scanProject({ root });
    const evaluation = evaluatePolicy(
      outcome.report,
      config({ fileLoc: 2, functionLoc: 2, gateEnabled: true, gateMetrics: ["fileLoc"] }),
    );

    expect(evaluation.gateViolations).toBe(1);
    const fileFinding = evaluation.report.findings.find(
      (finding) => finding.metric === "fileLoc",
    );
    expect(fileFinding?.severity).toBe("gate");
    const functionFinding = evaluation.report.findings.find(
      (finding) => finding.metric === "functionLoc",
    );
    expect(functionFinding?.severity).toBe("advisory");
  });

  it("treats complexity at the threshold as a finding and reports cycles", () => {
    const root = tempRoot();
    write(root, "src/a.ts", "import { b } from './b.js';\nexport function a(x: number) {\n  if (x) return 1;\n  return 0;\n}\n");
    write(root, "src/b.ts", "import { a } from './a.js';\nexport const b = 1;\n");
    const outcome = scanProject({ root });
    const evaluation = evaluatePolicy(outcome.report, config({ complexity: 2 }));

    expect(
      evaluation.report.findings.some(
        (finding) => finding.metric === "complexity" && finding.value === 2,
      ),
    ).toBe(true);
    expect(
      evaluation.report.findings.some((finding) => finding.metric === "dependencyCycle"),
    ).toBe(true);
  });

  it("applies exceptions without removing raw findings and expires them by date", () => {
    const root = tempRoot();
    write(root, "src/a.ts", "export function a() {\n  return 1;\n}\n");
    const outcome = scanProject({ root });
    const gateConfig = config({
      fileLoc: 2,
      gateEnabled: true,
      gateMetrics: ["fileLoc"],
    });
    const exception = {
      target: "src/a.ts",
      metric: "fileLoc" as const,
      rationale: "Known legacy file",
      owner: "team",
      expires: "2026-12-31",
    };

    const applied = evaluatePolicy(
      outcome.report,
      gateConfig,
      [exception],
      new Date("2026-12-12T00:00:00Z"),
    );
    expect(applied.gateViolations).toBe(0);
    expect(applied.report.findings.find((finding) => finding.metric === "fileLoc")?.value).toBe(3);
    expect(applied.report.findings.find((finding) => finding.metric === "fileLoc")?.severity).toBe(
      "advisory",
    );
    expect(applied.report.exceptions[0]).toMatchObject({
      status: "applied",
      findingIds: ["fileLoc:src/a.ts"],
    });

    const expired = evaluatePolicy(
      outcome.report,
      gateConfig,
      [{ ...exception, expires: "2000-01-01" }],
      new Date("2026-12-12T00:00:00Z"),
    );
    expect(expired.gateViolations).toBe(1);
    expect(expired.report.exceptions[0]?.status).toBe("expired");
    expect(expired.report.findings.find((finding) => finding.metric === "fileLoc")?.severity).toBe(
      "gate",
    );
  });
});
