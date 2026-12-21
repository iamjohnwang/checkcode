import { describe, expect, it } from "vitest";
import { AnalyzerRegistry, createDefaultRegistry } from "../../src/analyzers/index.js";

describe("analyzer registry", () => {
  it("registers the TypeScript/JavaScript adapter", () => {
    const registry = createDefaultRegistry();
    expect(registry.getForPath("src/app.ts")?.id).toBe("typescript");
    expect(registry.classify("src/app.js").language).toBe("javascript");
    expect(registry.classify("src/app.tsx").supported).toBe(true);
  });

  it("reports a language without an adapter as unsupported", () => {
    const registry = createDefaultRegistry();
    const classification = registry.classify("backend/App.java");
    expect(classification.supported).toBe(false);
    expect(classification.analyzer).toBeNull();
    expect(classification.language).toBe("java");
  });

  it("rejects duplicate adapter ids", () => {
    const registry = createDefaultRegistry();
    const adapter = registry.list()[0];
    expect(adapter).toBeDefined();
    expect(() => registry.register(adapter!)).toThrow(/already registered/);
  });
});
