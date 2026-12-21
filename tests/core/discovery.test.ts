import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createDefaultRegistry } from "../../src/analyzers/index.js";
import { discoverFiles } from "../../src/core/discovery.js";

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "checkcode-discovery-"));
  roots.push(root);
  return root;
}

function write(root: string, relativePath: string, content = ""): void {
  const target = join(root, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function git(root: string, ...args: string[]): void {
  execFileSync("git", args, { cwd: root, stdio: "ignore" });
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("source discovery", () => {
  it("uses tracked files by default and includes untracked files only on request", () => {
    const root = tempRoot();
    git(root, "init");
    write(root, ".gitignore", "ignored/\n");
    write(root, "src/tracked.ts", "export const tracked = 1;\n");
    write(root, "src/untracked.ts", "export const untracked = 1;\n");
    write(root, "ignored/hidden.ts", "export const hidden = 1;\n");
    git(root, "add", ".gitignore", "src/tracked.ts");

    const registry = createDefaultRegistry();
    const trackedOnly = discoverFiles({ root, registry });
    expect(trackedOnly.source).toBe("git");
    expect(trackedOnly.files.map((file) => file.relativePath)).toEqual([
      "src/tracked.ts",
    ]);
    expect(trackedOnly.counts.tracked).toBe(2);
    expect(trackedOnly.counts.untracked).toBe(0);

    const withUntracked = discoverFiles({ root, registry, includeUntracked: true });
    expect(withUntracked.files.map((file) => file.relativePath)).toContain(
      "src/untracked.ts",
    );
    expect(withUntracked.files.map((file) => file.relativePath)).not.toContain(
      "ignored/hidden.ts",
    );
    expect(withUntracked.counts.untracked).toBe(1);
  });

  it("applies exclusion globs and counts excluded files", () => {
    const root = tempRoot();
    git(root, "init");
    write(root, "src/a.ts", "export const a = 1;\n");
    write(root, "tests/a.test.ts", "export const testA = 1;\n");
    git(root, "add", "src/a.ts", "tests/a.test.ts");

    const result = discoverFiles({
      root,
      registry: createDefaultRegistry(),
      exclude: ["**/*.test.ts"],
    });

    expect(result.files.map((file) => file.relativePath)).toEqual(["src/a.ts"]);
    expect(result.counts.excluded).toBe(1);
    expect(result.excluded).toEqual([
      { relativePath: "tests/a.test.ts", pattern: "**/*.test.ts" },
    ]);
  });

  it("walks a non-Git project and reports category and unsupported counts", () => {
    const root = tempRoot();
    write(root, "src/app.ts", "export const app = 1;\n");
    write(root, "backend/App.java", "class App {}\n");
    write(root, "tests/app.test.ts", "export const testApp = 1;\n");
    write(root, "dist/app.js", "export const built = 1;\n");
    write(root, "vendor/lib.js", "export const lib = 1;\n");
    write(root, "README.md", "# Readme\n");

    const result = discoverFiles({
      root,
      registry: createDefaultRegistry(),
    });

    expect(result.source).toBe("filesystem");
    expect(result.files.map((file) => file.relativePath)).not.toContain("README.md");
    expect(result.counts.test).toBe(1);
    expect(result.counts.generated).toBe(1);
    expect(result.counts.vendor).toBe(1);
    expect(result.counts.unsupported).toBe(1);
    const java = result.files.find((file) => file.relativePath === "backend/App.java");
    expect(java).toMatchObject({ supported: false, language: "java" });
  });
});
