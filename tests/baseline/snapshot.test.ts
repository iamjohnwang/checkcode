import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  configFingerprint,
  createSnapshot,
  parseSnapshot,
  serializeSnapshot,
} from "../../src/baseline/snapshot.js";
import {
  listSnapshots,
  loadSnapshot,
  readGitState,
  saveBaselineBundle,
} from "../../src/baseline/store.js";
import type { ProjectConfig } from "../../src/config/config.js";
import { scanProject } from "../../src/core/scan.js";

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "checkcode-snapshot-"));
  roots.push(root);
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

function config(): ProjectConfig {
  return {
    schemaVersion: 1,
    include: ["**/*"],
    exclude: [],
    analyzers: [],
    thresholds: {
      fileLoc: 800,
      functionLoc: 80,
      complexity: 25,
      dependencyCycle: true,
    },
    gate: { enabled: false, metrics: ["fileLoc", "functionLoc", "complexity", "dependencyCycle"] },
  };
}

describe("baseline snapshots", () => {
  it("round-trips through the parser and separates meta from comparable data", () => {
    const root = tempRoot();
    const outcome = scanProject({ root });
    const snapshot = createSnapshot(
      outcome.report,
      config(),
      null,
      new Date("2026-12-12T00:00:00Z"),
    );
    const parsed = parseSnapshot(serializeSnapshot(snapshot));

    expect(parsed.schemaVersion).toBe("1.0");
    expect(parsed.meta.createdAt).toBe("2026-12-12T00:00:00.000Z");
    expect(parsed.meta.git).toBeNull();
    expect(parsed.comparable.configFingerprint).toBe(configFingerprint(config()));
    expect(parsed.comparable.files).toEqual([]);
  });

  it("saves, refuses to overwrite, lists and loads baselines", () => {
    const root = tempRoot();
    const outcome = scanProject({ root });
    const snapshot = createSnapshot(outcome.report, undefined, null);
    const target = saveBaselineBundle(root, "v0.1.0", {
      snapshot,
      summaryMarkdown: "# report\n",
      historyJson: "{}\n",
    });
    expect(target).toContain("v0.1.0");
    expect(existsSync(join(root, ".checkcode/baselines/v0.1.0/snapshot.json"))).toBe(
      true,
    );
    expect(existsSync(join(root, ".checkcode/baselines/v0.1.0/summary.md"))).toBe(true);

    expect(() =>
      saveBaselineBundle(root, "v0.1.0", {
        snapshot,
        summaryMarkdown: "# report\n",
        historyJson: "{}\n",
      }),
    ).toThrow(/already exists/);

    expect(() =>
      saveBaselineBundle(root, "../escape", {
        snapshot,
        summaryMarkdown: "# report\n",
        historyJson: "{}\n",
      }),
    ).toThrow(/Invalid baseline name/);

    expect(listSnapshots(root)).toEqual([
      {
        name: "v0.1.0",
        createdAt: snapshot.meta.createdAt,
        files: 0,
        complete: true,
        previous: null,
      },
    ]);
    expect(loadSnapshot(root, "v0.1.0")).toEqual(snapshot);
    expect(() => loadSnapshot(root, "missing")).toThrow(/not found/);
    expect(readGitState(root)).toBeNull();

    const replaced = createSnapshot(
      outcome.report,
      undefined,
      { commit: "abc123", branch: "main", dirty: false },
      new Date("2026-12-13T00:00:00Z"),
    );
    saveBaselineBundle(
      root,
      "v0.1.0",
      {
        snapshot: replaced,
        summaryMarkdown: "# replaced\n",
        historyJson: "{}\n",
      },
      { replace: true },
    );
    expect(loadSnapshot(root, "v0.1.0").meta.createdAt).toBe(
      "2026-12-13T00:00:00.000Z",
    );
    expect(loadSnapshot(root, "v0.1.0").meta.git?.branch).toBe("main");

  });

  it("records the current branch and commit from Git", () => {
    const root = tempRoot();
    execFileSync("git", ["init"], { cwd: root, stdio: "ignore" });
    writeFileSync(join(root, "a.ts"), "export const a = 1;\n");
    execFileSync("git", ["add", "a.ts"], { cwd: root, stdio: "ignore" });
    execFileSync(
      "git",
      ["-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "-m", "init"],
      { cwd: root, stdio: "ignore" },
    );

    const state = readGitState(root);
    expect(state?.branch).toBeTruthy();
    expect(state?.commit).toMatch(/^[a-f0-9]{40}$/);
    expect(state?.dirty).toBe(false);
  });

  it("changes the config fingerprint when analysis scope changes", () => {
    const base = configFingerprint(undefined);
    const full = configFingerprint(config());
    const narrowed = configFingerprint({ ...config(), include: ["src/**"] });
    expect(base).toMatch(/^[a-f0-9]{64}$/);
    expect(full).not.toBe(narrowed);
  });
});
