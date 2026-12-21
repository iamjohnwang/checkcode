import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "checkcode-subprocess-"));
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

describe("non-interactive CLI", () => {
  it("completes without a terminal and does not create project state", () => {
    const root = tempRoot();
    write(root, "src/a.ts", "export const a = 1;\n");

    const stdout = execFileSync(
      process.execPath,
      ["dist/cli.js", "scan", "--root", root, "--format", "json"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );

    expect(JSON.parse(stdout).summary.files).toBe(1);
    expect(existsSync(join(root, ".checkcode"))).toBe(false);
  });
});
