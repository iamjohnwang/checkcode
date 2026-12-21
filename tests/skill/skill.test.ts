import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runCli } from "../../src/cli.js";

const roots: string[] = [];
const repoRoot = resolve(process.cwd());

const SKILLS = [
  { id: "checkcode", references: [] as string[] },
  { id: "checkcode-check", references: ["report-interpretation.md"] },
  { id: "checkcode-suggest", references: ["report-interpretation.md"] },
  { id: "checkcode-apply", references: ["verification-checklist.md"] },
  { id: "checkcode-review", references: [] as string[] },
];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "checkcode-skill-"));
  roots.push(root);
  return root;
}

function capture(): { io: { stdout: (text: string) => void; stderr: (text: string) => void }; out: () => string } {
  let stdout = "";
  return {
    io: {
      stdout: (text) => {
        stdout += text;
      },
      stderr: () => undefined,
    },
    out: () => stdout,
  };
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("CheckCode skills", () => {
  it("has valid frontmatter for every stage", () => {
    for (const { id } of SKILLS) {
      const text = readFileSync(
        join(repoRoot, "skills", id, "SKILL.md"),
        "utf8",
      );
      expect(text.startsWith("---\n")).toBe(true);
      expect(text).toContain("name: " + id);
      expect(text).toMatch(/description: .+/);
    }
  });

  it("routes the three stages and keeps the deprecated alias", () => {
    const router = readFileSync(
      join(repoRoot, "skills", "checkcode", "SKILL.md"),
      "utf8",
    );
    for (const id of ["checkcode-check", "checkcode-suggest", "checkcode-apply"]) {
      expect(router).toContain(id);
    }

    const check = readFileSync(
      join(repoRoot, "skills", "checkcode-check", "SKILL.md"),
      "utf8",
    );
    expect(check).toContain("never edit source");

    const suggest = readFileSync(
      join(repoRoot, "skills", "checkcode-suggest", "SKILL.md"),
      "utf8",
    );
    expect(suggest).toContain(".checkcode/refactor");

    const apply = readFileSync(
      join(repoRoot, "skills", "checkcode-apply", "SKILL.md"),
      "utf8",
    );
    expect(apply).toContain("approved plan");

    const alias = readFileSync(
      join(repoRoot, "skills", "checkcode-review", "SKILL.md"),
      "utf8",
    );
    expect(alias).toContain("Deprecated");
  });

  it("documents commands that the CLI actually exposes", async () => {
    const sink = capture();
    expect(await runCli(["node", "checkcode", "--help"], sink.io)).toBe(0);
    for (const command of ["init", "scan", "baseline", "diff"]) {
      expect(sink.out()).toContain(command);
    }
  });

  it("performs a review-only scan without modifying source or creating policy state", async () => {
    const root = tempRoot();
    mkdirSync(join(root, "src"), { recursive: true });
    const sourcePath = join(root, "src/a.ts");
    const source = "export function a() {\n  return 1;\n}\n";
    writeFileSync(sourcePath, source);

    const sink = capture();
    expect(
      await runCli(["node", "checkcode", "scan", "--root", root, "--format", "json"], sink.io),
    ).toBe(0);
    expect(readFileSync(sourcePath, "utf8")).toBe(source);
    expect(existsSync(join(root, ".checkcode"))).toBe(false);
  });

  it("can be copied into an agent skill directory with its references", () => {
    const root = tempRoot();
    for (const { id, references } of SKILLS) {
      const destination = join(root, ".agents/skills", id);
      cpSync(join(repoRoot, "skills", id), destination, { recursive: true });
      expect(readFileSync(join(destination, "SKILL.md"), "utf8")).toContain(
        "name: " + id,
      );
      for (const reference of references) {
        expect(existsSync(join(destination, "references", reference))).toBe(true);
      }
    }
  });

  it("documents the staged installation locations", () => {
    const docs = readFileSync(join(repoRoot, "docs/guide/agent-skills.md"), "utf8");
    expect(docs).toContain(".agents/skills/");
    expect(docs).toContain("checkcode-check");
    expect(docs).toContain("checkcode-suggest");
    expect(docs).toContain("checkcode-apply");
    expect(docs).toContain("checkcode scan --format json");
  });
});
