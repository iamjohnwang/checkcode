import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runCli } from "../../src/cli.js";
import type { CliIO } from "../../src/commands/context.js";

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "checkcode-cli-"));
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

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("CLI", () => {
  it("prints help and exits 0", async () => {
    const sink = capture();
    const code = await runCli(["node", "checkcode", "--help"], sink.io);
    expect(code).toBe(0);
    expect(sink.out()).toContain("CheckCode v");
    expect(sink.out()).toContain("build");
    expect(sink.out()).toContain("Usage: checkcode");
  });

  it("maps unknown commands and invalid options to exit 2", async () => {
    const unknown = capture();
    expect(await runCli(["node", "checkcode", "frobnicate"], unknown.io)).toBe(2);
    expect(unknown.err()).toContain("unknown command");

    const invalid = capture();
    expect(
      await runCli(
        ["node", "checkcode", "scan", "--format", "xml"],
        invalid.io,
      ),
    ).toBe(2);
    expect(invalid.err()).toContain("Unknown format");
  });

  it("scans a fixture as JSON and reports the resolved root", async () => {
    const root = tempRoot();
    write(root, "src/a.ts", "export function a() {\n  return 1;\n}\n");
    const sink = capture();
    const code = await runCli(
      ["node", "checkcode", "scan", "--root", root, "--format", "json"],
      sink.io,
    );
    expect(code).toBe(0);
    const report = JSON.parse(sink.out());
    expect(report.schemaVersion).toBe("1.0");
    expect(report.project.root).toBe(root.split("\\").join("/"));
    expect(report.summary.files).toBe(1);
  });

  it("exits 2 on parse failure while still emitting a report", async () => {
    const root = tempRoot();
    write(root, "src/broken.ts", "function (");
    const sink = capture();
    const code = await runCli(
      ["node", "checkcode", "scan", "--root", root, "--format", "json"],
      sink.io,
    );
    expect(code).toBe(2);
    const report = JSON.parse(sink.out());
    expect(report.coverage.complete).toBe(false);
    expect(report.coverage.failedFiles).toBe(1);
    expect(sink.err()).toContain("Analysis incomplete");
  });

  it("writes full JSON and a summary Markdown by default", async () => {
    const root = tempRoot();
    write(root, "src/a.ts", "export function a() {\n  return 1;\n}\n");
    const sink = capture();
    const code = await runCli(["node", "checkcode", "scan", "--root", root], sink.io);
    expect(code).toBe(0);
    expect(sink.out()).toContain("Wrote .checkcode/reports/report.json");
    expect(sink.out()).toContain("Wrote .checkcode/reports/summary.md");

    const report = JSON.parse(
      readFileSync(join(root, ".checkcode/reports/report.json"), "utf8"),
    );
    expect(report.summary.files).toBe(1);
    const summary = readFileSync(
      join(root, ".checkcode/reports/summary.md"),
      "utf8",
    );
    expect(summary).toContain("# CheckCode summary");
    expect(summary).toContain("## Scorecard");
    expect(summary).toContain("Full report:");
  });

  it("applies built-in defaults when no config exists", async () => {
    const root = tempRoot();
    const body = ["export function complex() {"];
    for (let index = 0; index < 24; index += 1) {
      body.push("  if (true) { return 1; }");
    }
    body.push("  return 0;", "}");
    write(root, "src/complex.ts", body.join("\n") + "\n");

    const sink = capture();
    const code = await runCli(
      ["node", "checkcode", "scan", "--root", root, "--format", "json"],
      sink.io,
    );
    expect(code).toBe(0);
    const report = JSON.parse(sink.out());
    expect(report.findings).toEqual([
      expect.objectContaining({
        metric: "complexity",
        value: 25,
        threshold: 25,
        severity: "advisory",
      }),
    ]);
  });

  it("initializes without overwriting existing policy files", async () => {
    const root = tempRoot();
    const first = capture();
    expect(await runCli(["node", "checkcode", "init", "--root", root], first.io)).toBe(0);
    expect(first.out()).toContain("Created .checkcode/config.yaml");
    expect(first.out()).toContain("Created .checkcode/.gitignore");

    const configPath = join(root, ".checkcode/config.yaml");
    writeFileSync(configPath, "schemaVersion: 1\n# edited\n");
    const second = capture();
    expect(await runCli(["node", "checkcode", "init", "--root", root], second.io)).toBe(0);
    expect(second.out()).toContain("Skipped .checkcode/config.yaml");
    expect(readFileSync(configPath, "utf8")).toContain("# edited");
  });

  it("resolves the project root from a nested directory", async () => {
    const root = tempRoot();
    await runCli(["node", "checkcode", "init", "--root", root], capture().io);
    write(root, "packages/app/src/a.ts", "export const a = 1;\n");
    const sink = capture();
    const code = await runCli(
      [
        "node",
        "checkcode",
        "scan",
        "--root",
        join(root, "packages/app"),
        "--format",
        "json",
      ],
      sink.io,
    );
    expect(code).toBe(0);
    expect(JSON.parse(sink.out()).project.root).toBe(root.split("\\").join("/"));
  });

  it("writes reports atomically without creating project state", async () => {
    const root = tempRoot();
    write(root, "src/a.ts", "export const a = 1;\n");
    const outPath = join(root, "report.json");
    const sink = capture();
    const code = await runCli(
      [
        "node",
        "checkcode",
        "scan",
        "--root",
        root,
        "--format",
        "json",
        "--out",
        outPath,
      ],
      sink.io,
    );
    expect(code).toBe(0);
    expect(sink.out()).toBe("");
    expect(JSON.parse(readFileSync(outPath, "utf8")).summary.files).toBe(1);
    expect(existsSync(join(root, ".checkcode"))).toBe(false);
  });
});
