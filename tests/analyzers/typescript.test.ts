import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createTypescriptAnalyzer } from "../../src/analyzers/typescript.js";

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "checkcode-analyzer-"));
  roots.push(root);
  return root;
}

function write(root: string, relativePath: string, content = ""): void {
  const target = join(root, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

const METRICS_SOURCE = [
  "export function simple() {",
  "  return 1;",
  "}",
  "",
  "export function branchy(a: number, b: boolean) {",
  "  if (a > 0 && b) {",
  "    return a;",
  "  }",
  "  for (let i = 0; i < a; i++) {",
  "    a += i;",
  "  }",
  "  switch (a) {",
  "    case 1:",
  "      return 1;",
  "    default:",
  "      return 0;",
  "  }",
  "}",
  "",
  "const arrow = (x: number) => (x ? 1 : 2);",
  "",
  "class Box {",
  "  constructor(private value: number) {}",
  "  get size() {",
  "    return this.value;",
  "  }",
  "  method() {",
  "    try {",
  "      return 1;",
  "    } catch {",
  "      return 0;",
  "    }",
  "  }",
  "}",
  "",
].join("\n");

describe("TypeScript analyzer", () => {
  it("measures file and function physical LOC", () => {
    const analyzer = createTypescriptAnalyzer();
    const result = analyzer.analyze(
      { absolutePath: join(tmpdir(), "metrics.ts"), relativePath: "metrics.ts", text: METRICS_SOURCE },
      { root: tmpdir() },
    );

    expect(result.file.physicalLoc).toBe(34);
    const simple = result.file.functions.find((fn) => fn.qualifiedName === "simple");
    expect(simple).toMatchObject({ startLine: 1, endLine: 3, physicalLoc: 3 });
    const branchy = result.file.functions.find((fn) => fn.qualifiedName === "branchy");
    expect(branchy).toMatchObject({ startLine: 5, endLine: 18, physicalLoc: 14 });
  });

  it("computes complexity and isolates nested functions from their parent", () => {
    const analyzer = createTypescriptAnalyzer();
    const result = analyzer.analyze(
      { absolutePath: join(tmpdir(), "metrics.ts"), relativePath: "metrics.ts", text: METRICS_SOURCE },
      { root: tmpdir() },
    );

    const byName = new Map(result.file.functions.map((fn) => [fn.qualifiedName, fn]));
    expect(byName.get("simple")?.cyclomaticComplexity).toBe(1);
    expect(byName.get("branchy")?.cyclomaticComplexity).toBe(5);
    expect(byName.get("arrow")?.cyclomaticComplexity).toBe(2);
    expect(byName.get("Box.constructor")?.cyclomaticComplexity).toBe(1);
    expect(byName.get("Box.size")?.cyclomaticComplexity).toBe(1);
    expect(byName.get("Box.method")?.cyclomaticComplexity).toBe(2);
    expect(result.file.functions).toHaveLength(6);

    const nested = [
      "function outer() {",
      "  const inner = () => 1;",
      "  if (true) inner();",
      "}",
    ].join("\n");
    const nestedResult = analyzer.analyze(
      { absolutePath: join(tmpdir(), "nested.ts"), relativePath: "nested.ts", text: nested },
      { root: tmpdir() },
    );
    const outer = nestedResult.file.functions.find((fn) => fn.qualifiedName === "outer");
    expect(outer).toMatchObject({ startLine: 1, endLine: 4, physicalLoc: 4 });
    const inner = nestedResult.file.functions.find(
      (fn) => fn.qualifiedName === "outer.inner",
    );
    expect(inner).toMatchObject({ startLine: 2, endLine: 2, physicalLoc: 1 });
    expect(inner!.startLine).toBeGreaterThanOrEqual(outer!.startLine);
    expect(inner!.endLine).toBeLessThanOrEqual(outer!.endLine);
    expect(outer?.cyclomaticComplexity).toBe(2);
    expect(
      nestedResult.file.functions.find((fn) => fn.qualifiedName === "outer.inner")
        ?.cyclomaticComplexity,
    ).toBe(1);
  });

  it("enumerates function expressions, getters and setters", () => {
    const analyzer = createTypescriptAnalyzer();
    const source = [
      "const expr = function () { return 1; };",
      "const obj = {",
      "  set value(v: number) {",
      "    this.v = v;",
      "  },",
      "};",
    ].join("\n");
    const result = analyzer.analyze(
      { absolutePath: join(tmpdir(), "kinds.ts"), relativePath: "kinds.ts", text: source },
      { root: tmpdir() },
    );
    const byName = new Map(result.file.functions.map((fn) => [fn.qualifiedName, fn]));
    expect(byName.get("expr")?.kind).toBe("function-expression");
    expect(byName.get("value")?.kind).toBe("setter");
  });

  it("resolves internal imports and records unresolved and external specifiers", () => {
    const root = tempRoot();
    write(root, "src/helper.ts", "export const helper = 1;\n");
    write(root, "src/other.ts", "export const other = 1;\n");
    write(root, "src/legacy.cjs", "exports.legacy = 1;\n");
    write(root, "src/dynamic.ts", "export const dynamic = 1;\n");
    const text = [
      "import { helper } from './helper.js';",
      "export { other } from './other.js';",
      "const legacy = require('./legacy.cjs');",
      "const dynamic = import('./dynamic.js');",
      "import missing from './missing.js';",
      "import fs from 'node:fs';",
    ].join("\n");
    write(root, "src/main.ts", text);

    const analyzer = createTypescriptAnalyzer();
    const result = analyzer.analyze(
      { absolutePath: join(root, "src/main.ts"), relativePath: "src/main.ts", text },
      { root },
    );

    const bySpecifier = new Map(result.edges.map((edge) => [edge.specifier, edge]));
    expect(bySpecifier.get("./helper.js")).toMatchObject({ resolution: "internal", to: "src/helper.ts" });
    expect(bySpecifier.get("./other.js")).toMatchObject({ resolution: "internal", to: "src/other.ts" });
    expect(bySpecifier.get("./legacy.cjs")).toMatchObject({ resolution: "internal", to: "src/legacy.cjs" });
    expect(bySpecifier.get("./dynamic.js")).toMatchObject({
      resolution: "internal",
      to: "src/dynamic.ts",
    });
    const missing = result.edges.find((edge) => edge.specifier === "./missing.js");
    expect(missing).toMatchObject({ resolution: "unresolved", to: null });
    const external = result.edges.find((edge) => edge.specifier === "node:fs");
    expect(external).toMatchObject({ resolution: "external", to: null });
    expect(result.issues.some((issue) => issue.code === "unresolved-import")).toBe(true);
  });

  it("reports parse failures as issues", () => {
    const analyzer = createTypescriptAnalyzer();
    const result = analyzer.analyze(
      { absolutePath: join(tmpdir(), "broken.ts"), relativePath: "broken.ts", text: "function (" },
      { root: tmpdir() },
    );
    expect(result.issues.some((issue) => issue.code === "parse-error")).toBe(true);
  });
});
