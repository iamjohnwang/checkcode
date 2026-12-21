import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("CLI entry detection", () => {
  it("runs when invoked through a symlink or junction", () => {
    const root = mkdtempSync(join(tmpdir(), "checkcode-link-"));
    roots.push(root);
    const linkedRepo = join(root, "linked-repo");
    symlinkSync(
      resolve("."),
      linkedRepo,
      process.platform === "win32" ? "junction" : "dir",
    );

    const output = execFileSync(
      process.execPath,
      [join(linkedRepo, "dist", "cli.js"), "--help"],
      { encoding: "utf8" },
    );
    expect(output).toContain("Usage: checkcode");
  });
});
