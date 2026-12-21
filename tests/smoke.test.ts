import { describe, expect, it } from "vitest";
import { createProgram } from "../src/cli.js";

describe("checkcode CLI", () => {
  it("exposes the checkcode command", () => {
    const program = createProgram();
    expect(program.name()).toBe("checkcode");
    expect(program.helpInformation()).toContain("Usage: checkcode");
  });
});
