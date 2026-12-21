import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { scanProject } from "../../src/core/scan.js";
import { serializeReport } from "../../src/core/report.js";

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "checkcode-scan-"));
  roots.push(root);
  return root;
}

function write(root: string, relativePath: string, content: string): void {
  const target = join(root, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("scan pipeline", () => {
  it("builds a complete report and is repeatable for unchanged source", () => {
    const root = tempRoot();
    write(root, "src/a.ts", "export function a() {\n  return 1;\n}\n");

    const first = scanProject({ root });
    const second = scanProject({ root });

    expect(first.complete).toBe(true);
    expect(first.report.schemaVersion).toBe("1.0");
    expect(first.report.coverage).toMatchObject({
      selectedFiles: 1,
      analyzedFiles: 1,
      failedFiles: 0,
      complete: true,
    });
    expect(first.report.summary).toMatchObject({ files: 1, functions: 1, cycles: 0 });
    expect(Object.keys(first.report).sort()).toEqual([
      "analyzers",
      "coverage",
      "cycles",
      "exceptions",
      "files",
      "findings",
      "issues",
      "project",
      "schemaVersion",
      "skipped",
      "summary",
      "tool",
    ]);
    expect(serializeReport(first.report)).toBe(serializeReport(second.report));
  });

  it("reports parse failures, unsupported languages and cycles without pretending health", () => {
    const root = tempRoot();
    write(root, "src/a.ts", "import { b } from './b.js';\nexport function a() { return 1; }\n");
    write(root, "src/b.ts", "import { a } from './a.js';\nexport function b() { return 1; }\n");
    write(root, "src/broken.ts", "function (");
    write(root, "backend/App.java", "class App {}\n");

    const outcome = scanProject({ root });

    expect(outcome.complete).toBe(false);
    expect(outcome.report.coverage).toMatchObject({
      selectedFiles: 4,
      analyzedFiles: 3,
      unsupportedFiles: 1,
      failedFiles: 1,
      complete: false,
    });
    expect(outcome.report.issues.some((issue) => issue.code === "parse-error")).toBe(true);
    expect(outcome.report.cycles).toEqual([{ members: ["src/a.ts", "src/b.ts"] }]);
    expect(outcome.report.skipped.unsupported).toEqual([
      { path: "backend/App.java", language: "java" },
    ]);
  });
});
