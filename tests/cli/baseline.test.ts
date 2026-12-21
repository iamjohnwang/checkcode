import {
  existsSync,
  mkdirSync,
  mkdtempSync,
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
  const root = mkdtempSync(join(tmpdir(), "checkcode-cli-baseline-"));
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
  expect(await runCli(["node", "checkcode", "init", "--root", root], capture().io)).toBe(0);
}

function config(root: string, yaml: string): void {
  writeFileSync(join(root, ".checkcode/config.yaml"), yaml);
}

const LOW_THRESHOLDS = [
  "schemaVersion: 1",
  "thresholds:",
  "  fileLoc: 2",
  "  functionLoc: 2",
  "  complexity: 2",
].join("\n");

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("CLI baselines", () => {
  it("saves, lists and refuses to overwrite a baseline", async () => {
    const root = tempRoot();
    await init(root);
    config(root, LOW_THRESHOLDS);
    write(root, "src/a.ts", "export function a() {\n  return 1;\n}\n");

    const save = capture();
    expect(
      await runCli(["node", "checkcode", "baseline", "save", "v1", "--root", root], save.io),
    ).toBe(0);
    expect(save.out()).toContain("Saved baseline 'v1'");

    const list = capture();
    expect(
      await runCli(["node", "checkcode", "baseline", "list", "--root", root], list.io),
    ).toBe(0);
    expect(list.out()).toContain("v1");

    const duplicate = capture();
    expect(
      await runCli(["node", "checkcode", "baseline", "save", "v1", "--root", root], duplicate.io),
    ).toBe(2);
    expect(duplicate.err()).toContain("already exists");

    const replace = capture();
    expect(
      await runCli(
        ["node", "checkcode", "baseline", "save", "v1", "--replace", "--root", root],
        replace.io,
      ),
    ).toBe(0);
    expect(replace.out()).toContain("Saved baseline 'v1'");
  });

  it("diffs current source against a baseline", async () => {
    const root = tempRoot();
    await init(root);
    config(root, LOW_THRESHOLDS);
    write(root, "src/a.ts", "export function a() {\n  return 1;\n}\n");
    await runCli(["node", "checkcode", "baseline", "save", "v1", "--root", root], capture().io);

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
        "",
      ].join("\n"),
    );

    const sink = capture();
    const code = await runCli(
      ["node", "checkcode", "diff", "--baseline", "v1", "--root", root, "--format", "json"],
      sink.io,
    );
    expect(code).toBe(0);
    const diff = JSON.parse(sink.out());
    expect(diff.baseline.name).toBe("v1");
    expect(diff.summary.findingsWorsening).toBeGreaterThan(0);
    expect(diff.metrics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ metric: "fileLoc", direction: "worsened" }),
      ]),
    );
  });

  it("refuses incompatible baselines and incomplete scans", async () => {
    const root = tempRoot();
    await init(root);
    config(root, LOW_THRESHOLDS);
    write(root, "src/a.ts", "export function a() {\n  return 1;\n}\n");
    await runCli(["node", "checkcode", "baseline", "save", "v1", "--root", root], capture().io);

    config(
      root,
      [
        "schemaVersion: 1",
        "include:",
        '  - "src/**"',
        "thresholds:",
        "  fileLoc: 2",
      ].join("\n"),
    );
    const incompatible = capture();
    expect(
      await runCli(
        ["node", "checkcode", "diff", "--baseline", "v1", "--root", root, "--format", "json"],
        incompatible.io,
      ),
    ).toBe(2);
    expect(incompatible.err()).toContain("incompatible");

    write(root, "src/broken.ts", "function (");
    const incomplete = capture();
    expect(
      await runCli(
        ["node", "checkcode", "baseline", "save", "v2", "--root", root],
        incomplete.io,
      ),
    ).toBe(2);
    expect(incomplete.err()).toContain("refusing to save");
    expect(existsSync(join(root, ".checkcode/baselines/v2"))).toBe(false);
  });

  it("infers history order and stores the previous diff", async () => {
    const root = tempRoot();
    await init(root);
    config(root, LOW_THRESHOLDS);
    write(root, "src/a.ts", "export function a() {\n  return 1;\n}\n");
    await runCli(["node", "checkcode", "baseline", "save", "v1", "--root", root], capture().io);
    write(root, "src/a.ts", "export function a() {\n  return 1;\n}\nexport function b() {\n  return 2;\n}\n");
    await runCli(["node", "checkcode", "baseline", "save", "v2", "--root", root], capture().io);
    write(
      root,
      "src/a.ts",
      [
        "export function a(x: number) {",
        "  if (x > 0) return 1;",
        "  return 0;",
        "}",
        "export function b() {",
        "  return 2;",
        "}",
        "export function c() {",
        "  return 3;",
        "}",
        "",
      ].join("\n"),
    );
    await runCli(["node", "checkcode", "baseline", "save", "v3", "--root", root], capture().io);

    const v3 = JSON.parse(
      readFileSync(join(root, ".checkcode/baselines/v3/snapshot.json"), "utf8"),
    );
    expect(v3.meta.previous).toBe("v2");
    const history = JSON.parse(
      readFileSync(join(root, ".checkcode/baselines/v3/history.json"), "utf8"),
    );
    expect(history.order.map((entry: { name: string }) => entry.name)).toEqual([
      "v1",
      "v2",
      "v3",
    ]);
    expect(
      existsSync(join(root, ".checkcode/baselines/v3/diff-from-origin.json")),
    ).toBe(false);
    expect(
      existsSync(join(root, ".checkcode/baselines/v3/diff-from-previous.json")),
    ).toBe(true);
    const previousDiff = JSON.parse(
      readFileSync(join(root, ".checkcode/baselines/v3/diff-from-previous.json"), "utf8"),
    );
    expect(previousDiff.baseline.name).toBe("v2");

    const list = capture();
    expect(
      await runCli(["node", "checkcode", "baseline", "list", "--root", root], list.io),
    ).toBe(0);
    expect(list.out()).toContain("v3");
    expect(list.out()).toContain("previous=v2");
  });

  it("reports a missing baseline", async () => {
    const root = tempRoot();
    await init(root);
    const sink = capture();
    expect(
      await runCli(
        ["node", "checkcode", "diff", "--baseline", "missing", "--root", root],
        sink.io,
      ),
    ).toBe(2);
    expect(sink.err()).toContain("not found");
  });
});
