import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { BaselineError } from "./errors.js";
import {
  parseSnapshot,
  serializeSnapshot,
  type GitState,
  type Snapshot,
} from "./snapshot.js";

const NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export function baselinesDir(root: string): string {
  return join(root, ".checkcode", "baselines");
}

export function baselineDir(root: string, name: string): string {
  return join(baselinesDir(root), name);
}

export interface BaselineBundle {
  snapshot: Snapshot;
  summaryMarkdown: string;
  historyJson: string;
  diffFromPreviousJson?: string;
  diffFromPreviousMarkdown?: string;
}

export function validateBaselineName(name: string): void {
  if (!NAME_PATTERN.test(name)) {
    throw new BaselineError(
      `Invalid baseline name '${name}': use letters, digits, dot, underscore or dash, starting with a letter or digit.`,
    );
  }
}

export interface SaveBaselineOptions {
  replace?: boolean;
}

export function saveBaselineBundle(
  root: string,
  name: string,
  bundle: BaselineBundle,
  options: SaveBaselineOptions = {},
): string {
  validateBaselineName(name);
  const directory = baselinesDir(root);
  mkdirSync(directory, { recursive: true });
  const target = baselineDir(root, name);
  if (existsSync(join(directory, `${name}.json`))) {
    throw new BaselineError(
      `A legacy baseline file '${name}.json' exists; remove it before saving the directory form.`,
    );
  }
  if (existsSync(target) && options.replace !== true) {
    throw new BaselineError(
      `Baseline '${name}' already exists; use --replace to refresh it or choose another name.`,
    );
  }

  const temporary = join(
    directory,
    `.tmp-${process.pid}-${Date.now()}`,
  );
  const backup = join(
    directory,
    `.backup-${process.pid}-${Date.now()}`,
  );
  mkdirSync(temporary);
  let movedExisting = false;
  try {
    writeFileSync(
      join(temporary, "snapshot.json"),
      serializeSnapshot(bundle.snapshot),
    );
    writeFileSync(join(temporary, "summary.md"), bundle.summaryMarkdown);
    writeFileSync(join(temporary, "history.json"), bundle.historyJson);
    if (bundle.diffFromPreviousJson !== undefined) {
      writeFileSync(join(temporary, "diff-from-previous.json"), bundle.diffFromPreviousJson);
    }
    if (bundle.diffFromPreviousMarkdown !== undefined) {
      writeFileSync(join(temporary, "diff-from-previous.md"), bundle.diffFromPreviousMarkdown);
    }
    if (existsSync(target)) {
      renameSync(target, backup);
      movedExisting = true;
    }
    renameSync(temporary, target);
    if (movedExisting) {
      rmSync(backup, { recursive: true, force: true });
    }
  } catch (error) {
    if (movedExisting && !existsSync(target) && existsSync(backup)) {
      try {
        renameSync(backup, target);
      } catch {
        // Keep the original error; backup remains for manual recovery.
      }
    }
    rmSync(temporary, { recursive: true, force: true });
    throw error;
  }
  return target;
}

export function loadSnapshot(root: string, name: string): Snapshot {
  validateBaselineName(name);
  const target = join(baselineDir(root, name), "snapshot.json");
  if (!existsSync(target)) {
    throw new BaselineError(
      `Baseline '${name}' not found in ${baselinesDir(root)}.`,
    );
  }
  return parseSnapshot(readFileSync(target, "utf8"));
}

export interface BaselineListItem {
  name: string;
  createdAt: string;
  files: number;
  complete: boolean;
  previous: string | null;
}

export function listSnapshots(root: string): BaselineListItem[] {
  const directory = baselinesDir(root);
  if (!existsSync(directory)) return [];
  const items: BaselineListItem[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const snapshotPath = join(directory, entry.name, "snapshot.json");
    if (!existsSync(snapshotPath)) continue;
    try {
      const snapshot = parseSnapshot(readFileSync(snapshotPath, "utf8"));
      items.push({
        name: entry.name,
        createdAt: snapshot.meta.createdAt,
        files: snapshot.comparable.files.length,
        complete: snapshot.meta.coverage.complete,
        previous: snapshot.meta.previous,
      });
    } catch (error) {
      throw new BaselineError(
        `Baseline directory '${entry.name}' is invalid: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  return items.sort((left, right) => left.name.localeCompare(right.name));
}

export function readGitState(root: string): GitState | null {
  try {
    const commit = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    const status = execFileSync("git", ["status", "--porcelain"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const branch = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return {
      commit: commit || null,
      branch: branch.length > 0 && branch !== "HEAD" ? branch : null,
      dirty: status.trim().length > 0,
    };
  } catch {
    return null;
  }
}
