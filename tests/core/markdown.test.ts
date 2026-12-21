import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { renderMarkdown } from "../../src/core/markdown.js";
import { scanProject } from "../../src/core/scan.js";

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "checkcode-markdown-"));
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

describe("Markdown report", () => {
  it("agrees with the report model on summary and coverage counts", () => {
    const root = tempRoot();
    write(root, "src/a.ts", "export function a() {\n  return 1;\n}\n");
    const { report } = scanProject({ root });
    const markdown = renderMarkdown(report);

    expect(markdown).toContain("# CheckCode report");
    expect(markdown).toContain("## Scorecard");
    expect(markdown).toContain("## Top files by size");
    expect(markdown).toContain("## Top complexity functions");
    expect(markdown).toContain(String(report.summary.files));
    expect(markdown).toContain(String(report.summary.functions));
    expect(markdown).toContain(String(report.coverage.selectedFiles));
    expect(markdown).toContain("Complete");
    expect(markdown).toContain("Metrics are diagnostic signals");
    expect(markdown).toContain("src/a.ts");
  });
});
