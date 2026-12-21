import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { extname, join } from "node:path";
import { minimatch } from "minimatch";
import type { AnalyzerRegistry } from "../analyzers/registry.js";
import type { Analyzer } from "../analyzers/types.js";

export type FileCategory = "source" | "test" | "generated" | "vendor";

export interface DiscoveryOptions {
  root: string;
  registry: AnalyzerRegistry;
  includeUntracked?: boolean;
  include?: readonly string[];
  exclude?: readonly string[];
  analyzerFor?: (path: string) => Analyzer | undefined;
}

export interface DiscoveredFile {
  absolutePath: string;
  relativePath: string;
  language: string | null;
  supported: boolean;
  category: FileCategory;
  analyzerId: string | null;
}

export interface ExcludedFile {
  relativePath: string;
  pattern: string;
}

export interface SkippedDirectory {
  relativePath: string;
  reason: "git-metadata" | "vendor";
}

export interface DiscoveryCounts {
  candidates: number;
  selected: number;
  excluded: number;
  tracked: number;
  untracked: number;
  test: number;
  generated: number;
  vendor: number;
  unsupported: number;
}

export interface DiscoveryResult {
  source: "git" | "filesystem";
  files: DiscoveredFile[];
  excluded: ExcludedFile[];
  skippedDirectories: SkippedDirectory[];
  counts: DiscoveryCounts;
}

const VENDOR_PATTERN = /(^|\/)(node_modules|vendor|third_party|third-party|bower_components)(\/|$)/i;
const GENERATED_PATTERN =
  /(^|\/)(dist|build|out|coverage|\.next|\.nuxt|\.turbo|generated|gen)(\/|$)|(\.generated|\.min)\.[^.]+$|\.d\.ts$/i;
const TEST_PATTERN = /(^|\/)(__tests__|tests?|specs?)(\/|$)|\.(test|spec)\.[^.]+$/i;

const KNOWN_SOURCE_EXTENSIONS = new Set([
  ".java",
  ".kt",
  ".kts",
  ".py",
  ".rb",
  ".go",
  ".rs",
  ".php",
  ".cs",
  ".fs",
  ".swift",
  ".scala",
  ".c",
  ".h",
  ".cc",
  ".cpp",
  ".hpp",
  ".m",
  ".mm",
  ".dart",
  ".lua",
  ".r",
  ".vue",
  ".svelte",
  ".sql",
  ".sh",
  ".ps1",
]);

function toPosix(path: string): string {
  return path.split("\\").join("/");
}

function categorize(relativePath: string): FileCategory {
  if (VENDOR_PATTERN.test(relativePath)) return "vendor";
  if (GENERATED_PATTERN.test(relativePath)) return "generated";
  if (TEST_PATTERN.test(relativePath)) return "test";
  return "source";
}

function isGitRepository(root: string): boolean {
  try {
    const output = execFileSync("git", ["rev-parse", "--is-inside-work-tree"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return output.trim() === "true";
  } catch {
    return false;
  }
}

function gitList(root: string, args: string[]): string[] {
  const output = execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return output
    .split("\0")
    .filter((path) => path.length > 0)
    .map(toPosix);
}

interface WalkResult {
  paths: string[];
  skipped: SkippedDirectory[];
}

function walk(root: string): WalkResult {
  const paths: string[] = [];
  const skipped: SkippedDirectory[] = [];
  const pending: string[] = [""];

  while (pending.length > 0) {
    const directory = pending.pop()!;
    const entries = readdirSync(join(root, directory), { withFileTypes: true });

    for (const entry of entries) {
      const relativePath = directory === "" ? entry.name : `${directory}/${entry.name}`;
      if (entry.isSymbolicLink()) {
        continue;
      }
      if (entry.isDirectory()) {
        if (entry.name === ".git") {
          skipped.push({ relativePath, reason: "git-metadata" });
        } else if (entry.name === "node_modules") {
          skipped.push({ relativePath, reason: "vendor" });
        } else {
          pending.push(relativePath);
        }
      } else if (entry.isFile()) {
        paths.push(relativePath);
      }
    }
  }

  return { paths, skipped };
}

export function discoverFiles(options: DiscoveryOptions): DiscoveryResult {
  const { root, registry } = options;
  const include = options.include ?? ["**/*"];
  const exclude = options.exclude ?? [];
  const counts: DiscoveryCounts = {
    candidates: 0,
    selected: 0,
    excluded: 0,
    tracked: 0,
    untracked: 0,
    test: 0,
    generated: 0,
    vendor: 0,
    unsupported: 0,
  };

  let source: "git" | "filesystem";
  let paths: string[];
  let skippedDirectories: SkippedDirectory[] = [];

  if (isGitRepository(root)) {
    source = "git";
    const tracked = gitList(root, ["ls-files", "-z", "--cached"]);
    counts.tracked = tracked.length;
    paths = tracked;
    if (options.includeUntracked) {
      const untracked = gitList(root, [
        "ls-files",
        "-z",
        "--others",
        "--exclude-standard",
      ]);
      counts.untracked = untracked.length;
      paths = [...new Set([...tracked, ...untracked])];
    }
  } else {
    source = "filesystem";
    const walked = walk(root);
    paths = walked.paths;
    skippedDirectories = walked.skipped;
  }

  const files: DiscoveredFile[] = [];
  const excluded: ExcludedFile[] = [];

  for (const relativePath of paths.sort()) {
    counts.candidates += 1;
    const mappedAnalyzer = options.analyzerFor?.(relativePath);
    const analyzer =
      mappedAnalyzer !== undefined && mappedAnalyzer.supports(relativePath)
        ? mappedAnalyzer
        : registry.getForPath(relativePath);
    const classification =
      analyzer !== undefined
        ? {
            language: analyzer.languageFor(relativePath),
            supported: true,
            analyzer,
          }
        : registry.classify(relativePath);
    const extension = extname(relativePath).toLowerCase();
    if (!classification.supported && !KNOWN_SOURCE_EXTENSIONS.has(extension)) {
      continue;
    }

    if (!include.some((candidate) => minimatch(relativePath, candidate, { dot: true }))) {
      continue;
    }

    const pattern = exclude.find((candidate) =>
      minimatch(relativePath, candidate, { dot: true }),
    );
    if (pattern !== undefined) {
      counts.excluded += 1;
      excluded.push({ relativePath, pattern });
      continue;
    }

    const category = categorize(relativePath);
    files.push({
      absolutePath: join(root, relativePath),
      relativePath,
      language: classification.language,
      supported: classification.supported,
      category,
      analyzerId: analyzer?.id ?? null,
    });
    counts.selected += 1;
    if (category !== "source") {
      counts[category] += 1;
    }
    if (!classification.supported) {
      counts.unsupported += 1;
    }
  }

  return { source, files, excluded, skippedDirectories, counts };
}
