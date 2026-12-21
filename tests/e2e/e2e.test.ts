import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runCli } from "../../src/cli.js";
import type { CliIO } from "../../src/commands/context.js";

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "checkcode-e2e-"));
  roots.push(root);
  return root;
}

function write(root: string, relativePath: string, content: string): void {
  const target = join(root, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function capture(): { io: CliIO; out: () => string; err: () => string } {
  let stdout = "";
  let stderr = "";
  return {
    io: {
      stdout: (text) => {
        stdout += text;
      },
      stderr: (text) => {
        stderr += text;
      },
    },
    out: () => stdout,
    err: () => stderr,
  };
}

async function run(root: string, args: string[]): Promise<{ code: number; out: string; err: string }> {
  const sink = capture();
  const code = await runCli(["node", "checkcode", ...args, "--root", root], sink.io);
  return { code, out: sink.out(), err: sink.err() };
}

function config(root: string, gate: boolean): void {
  writeFileSync(
    join(root, ".checkcode/config.yaml"),
    [
      "schemaVersion: 1",
      "thresholds:",
      "  fileLoc: 2",
      "  functionLoc: 2",
      "  complexity: 2",
      "gate:",
      `  enabled: ${gate}`,
    ].join("\n"),
  );
}

function baselineNames(root: string): string[] {
  try {
    return readdirSync(join(root, ".checkcode/baselines")).sort();
  } catch {
    return [];
  }
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("end-to-end workflow", () => {
  it("runs init, scan, two baselines, diff, gate on/off and keeps source state explicit", async () => {
    const root = tempRoot();
    expect((await run(root, ["init"])).code).toBe(0);
    config(root, false);
    write(root, "src/a.ts", "export function a() {\n  return 1;\n}\n");
    write(root, "backend/App.java", "class App {}\n");

    const json = await run(root, ["scan", "--format", "json"]);
    expect(json.code).toBe(0);
    const report = JSON.parse(json.out);
    expect(report.coverage).toMatchObject({
      selectedFiles: 2,
      analyzedFiles: 1,
      unsupportedFiles: 1,
      complete: true,
    });
    expect(report.skipped.unsupported).toEqual([
      { path: "backend/App.java", language: "java" },
    ]);

    const markdown = await run(root, ["scan", "--format", "markdown"]);
    expect(markdown.code).toBe(0);
    expect(markdown.out).toContain("src/a.ts");
    expect(markdown.out).toContain("backend/App.java");
    for (const value of [
      report.summary.files,
      report.summary.functions,
      report.coverage.selectedFiles,
    ]) {
      expect(markdown.out).toContain(String(value));
    }

    expect((await run(root, ["baseline", "save", "v1"])).code).toBe(0);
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
    expect((await run(root, ["baseline", "save", "v2"])).code).toBe(0);
    expect(baselineNames(root)).toEqual(["v1", "v2"]);
    expect(existsSync(join(root, ".checkcode/baselines/v2/snapshot.json"))).toBe(true);
    expect(existsSync(join(root, ".checkcode/baselines/v2/summary.md"))).toBe(true);
    expect(
      existsSync(join(root, ".checkcode/baselines/v2/diff-from-origin.json")),
    ).toBe(false);
    expect(
      existsSync(join(root, ".checkcode/baselines/v2/diff-from-previous.json")),
    ).toBe(true);
    expect(
      existsSync(join(root, ".checkcode/baselines/v2/diff-from-previous.md")),
    ).toBe(true);
    expect(
      existsSync(join(root, ".checkcode/baselines/v1/diff-from-previous.json")),
    ).toBe(false);
    const v2Snapshot = JSON.parse(
      readFileSync(join(root, ".checkcode/baselines/v2/snapshot.json"), "utf8"),
    );
    expect(v2Snapshot.meta.previous).toBe("v1");
    const v2Report = readFileSync(
      join(root, ".checkcode/baselines/v2/summary.md"),
      "utf8",
    );
    expect(v2Report).not.toContain(root.split("\\").join("/"));
    expect(v2Report).toContain("**Root**: \`.\`");
    expect(v2Report).toContain("## Scorecard");
    expect(v2Report).toContain("## Top files");
    expect(v2Report).toContain("## Top functions");
    expect(v2Report).toContain("## Findings");
    expect(v2Report).toContain("## Historical baselines");
    expect(v2Report).toContain("## Trend");
    expect(v2Report).toContain("## Biggest changes vs previous");
    expect(v2Report).toContain("### File LOC");
    expect(v2Report).toContain("### Function complexity");
    expect(v2Report).toContain("Full report:");
    const history = JSON.parse(
      readFileSync(join(root, ".checkcode/baselines/v2/history.json"), "utf8"),
    );
    expect(history.order.map((entry: { name: string }) => entry.name)).toEqual([
      "v1",
      "v2",
    ]);

    const before = baselineNames(root);
    const diff = await run(root, ["diff", "--baseline", "v1", "--format", "json"]);
    expect(diff.code).toBe(0);
    const diffReport = JSON.parse(diff.out);
    expect(diffReport.summary.findingsWorsening).toBeGreaterThan(0);
    expect(diffReport.summary.functionsAdded).toBe(1);
    expect(baselineNames(root)).toEqual(before);

    const advisory = await run(root, ["scan", "--format", "json"]);
    expect(advisory.code).toBe(0);

    config(root, true);
    const gated = await run(root, ["scan", "--format", "json"]);
    expect(gated.code).toBe(1);
    expect(gated.err).toContain("Gate failed");

    write(root, "src/broken.ts", "function (");
    const failed = await run(root, ["scan", "--format", "json"]);
    expect(failed.code).toBe(2);
    expect(failed.err).toContain("Analysis incomplete");
    expect(baselineNames(root)).toEqual(before);
  });
});
