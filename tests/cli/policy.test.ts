import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runCli } from "../../src/cli.js";
import type { CliIO } from "../../src/commands/context.js";

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "checkcode-cli-policy-"));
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

async function init(root: string): Promise<void> {
  const sink = capture();
  const code = await runCli(["node", "checkcode", "init", "--root", root], sink.io);
  expect(code).toBe(0);
}

function config(root: string, yaml: string): void {
  writeFileSync(join(root, ".checkcode/config.yaml"), yaml);
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("CLI policy", () => {
  it("exits 1 when an enabled gate finds a violation", async () => {
    const root = tempRoot();
    await init(root);
    config(
      root,
      [
        "schemaVersion: 1",
        "thresholds:",
        "  fileLoc: 2",
        "gate:",
        "  enabled: true",
        "  metrics: [fileLoc]",
      ].join("\n"),
    );
    write(root, "src/a.ts", "export function a() {\n  return 1;\n}\n");

    const sink = capture();
    const code = await runCli(
      ["node", "checkcode", "scan", "--root", root, "--format", "json"],
      sink.io,
    );
    expect(code).toBe(1);
    const report = JSON.parse(sink.out());
    expect(report.findings).toHaveLength(1);
    expect(report.findings[0]).toMatchObject({
      metric: "fileLoc",
      severity: "gate",
      value: 3,
      threshold: 2,
    });
    expect(sink.err()).toContain("Gate failed");
  });

  it("keeps scanner failures at exit 2 even when a gate is enabled", async () => {
    const root = tempRoot();
    await init(root);
    config(
      root,
      [
        "schemaVersion: 1",
        "thresholds:",
        "  fileLoc: 2",
        "gate:",
        "  enabled: true",
      ].join("\n"),
    );
    write(root, "src/broken.ts", "function (");

    const sink = capture();
    const code = await runCli(
      ["node", "checkcode", "scan", "--root", root, "--format", "json"],
      sink.io,
    );
    expect(code).toBe(2);
    expect(sink.err()).toContain("Analysis incomplete");
    expect(sink.err()).not.toContain("Gate failed");
  });

  it("exits 2 with an actionable message for invalid configuration", async () => {
    const root = tempRoot();
    await init(root);
    config(root, "schemaVersion: 1\nthresholds:\n  fileLoc: nope\n");
    write(root, "src/a.ts", "export const a = 1;\n");

    const sink = capture();
    const code = await runCli(
      ["node", "checkcode", "scan", "--root", root, "--format", "json"],
      sink.io,
    );
    expect(code).toBe(2);
    expect(sink.err()).toMatch(/thresholds\.fileLoc: expected a positive integer/);
  });

  it("applies configured exclusions and reports them separately", async () => {
    const root = tempRoot();
    await init(root);
    config(
      root,
      [
        "schemaVersion: 1",
        "exclude:",
        '  - "tests/**"',
        "thresholds:",
        "  fileLoc: 800",
      ].join("\n"),
    );
    write(root, "src/a.ts", "export const a = 1;\n");
    write(root, "tests/a.test.ts", "export const testA = 1;\n");

    const sink = capture();
    const code = await runCli(
      ["node", "checkcode", "scan", "--root", root, "--format", "json"],
      sink.io,
    );
    expect(code).toBe(0);
    const report = JSON.parse(sink.out());
    expect(report.files.map((file: { path: string }) => file.path)).toEqual(["src/a.ts"]);
    expect(report.coverage.excludedFiles).toBe(1);
    expect(report.skipped.excluded).toEqual([
      { relativePath: "tests/a.test.ts", pattern: "tests/**" },
    ]);
  });

  it("downgrades a gated finding covered by a valid exception", async () => {
    const root = tempRoot();
    await init(root);
    config(
      root,
      [
        "schemaVersion: 1",
        "thresholds:",
        "  fileLoc: 2",
        "gate:",
        "  enabled: true",
        "  metrics: [fileLoc]",
      ].join("\n"),
    );
    write(
      root,
      ".checkcode/exceptions.yaml",
      [
        "exceptions:",
        "  - target: src/a.ts",
        "    metric: fileLoc",
        "    rationale: Known legacy file",
        "    owner: team",
        "    expires: 2026-12-31",
      ].join("\n"),
    );
    write(root, "src/a.ts", "export function a() {\n  return 1;\n}\n");

    const sink = capture();
    const code = await runCli(
      ["node", "checkcode", "scan", "--root", root, "--format", "json"],
      sink.io,
    );
    expect(code).toBe(0);
    const report = JSON.parse(sink.out());
    expect(report.findings[0].severity).toBe("advisory");
    expect(report.findings[0].value).toBe(3);
    expect(report.exceptions[0]).toMatchObject({
      status: "applied",
      target: "src/a.ts",
    });
  });
});
