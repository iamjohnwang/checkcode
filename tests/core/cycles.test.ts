import { describe, expect, it } from "vitest";
import { findCycleComponents } from "../../src/core/cycles.js";
import type { DependencyEdge } from "../../src/analyzers/types.js";

function edge(from: string, to: string): DependencyEdge {
  return { from, to, specifier: "./" + to, kind: "import", resolution: "internal" };
}

describe("cycle detection", () => {
  it("reports strongly connected components and self-loops", () => {
    const components = findCycleComponents(
      ["a.ts", "b.ts", "c.ts", "d.ts", "e.ts"],
      [edge("a.ts", "b.ts"), edge("b.ts", "a.ts"), edge("c.ts", "c.ts"), edge("d.ts", "e.ts")],
    );
    expect(components).toEqual([
      { members: ["a.ts", "b.ts"] },
      { members: ["c.ts"] },
    ]);
  });

  it("returns no components for an acyclic graph", () => {
    const components = findCycleComponents(
      ["a.ts", "b.ts", "c.ts"],
      [edge("a.ts", "b.ts"), edge("b.ts", "c.ts")],
    );
    expect(components).toEqual([]);
  });
});
