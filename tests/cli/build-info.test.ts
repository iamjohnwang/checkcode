import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("build metadata", () => {
  it("writes version and commit information during build", () => {
    const pkg = JSON.parse(readFileSync(join(resolve("."), "package.json"), "utf8")) as {
      version: string;
    };
    const info = JSON.parse(
      readFileSync(join(resolve("."), "dist", "build-info.json"), "utf8"),
    ) as {
      version: string;
      commit: string | null;
      builtAt: string;
    };

    expect(info.version).toBe(pkg.version);
    expect(info.commit === null || /^[a-f0-9]{7,}$/.test(info.commit)).toBe(true);
    expect(info.builtAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});
