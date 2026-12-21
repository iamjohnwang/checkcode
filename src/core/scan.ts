import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createDefaultRegistry } from "../analyzers/index.js";
import { analyzerForPath, type ProjectConfig } from "../config/config.js";
import type { AnalyzerRegistry } from "../analyzers/registry.js";
import type { AnalysisIssue, DependencyEdge } from "../analyzers/types.js";
import { VERSION } from "../version.js";
import { findCycleComponents } from "./cycles.js";
import { discoverFiles } from "./discovery.js";
import {
  REPORT_SCHEMA_VERSION,
  summarizeAnalyzer,
  type FunctionRecordFile,
  type Report,
  type UnsupportedFile,
} from "./report.js";

export interface ScanOptions {
  root: string;
  registry?: AnalyzerRegistry;
  config?: ProjectConfig;
  includeUntracked?: boolean;
  exclude?: readonly string[];
}

export interface ScanOutcome {
  report: Report;
  complete: boolean;
}

function toPosix(path: string): string {
  return path.split("\\").join("/");
}

export function scanProject(options: ScanOptions): ScanOutcome {
  const absoluteRoot = resolve(options.root);
  const registry = options.registry ?? createDefaultRegistry();
  const discovery = discoverFiles({
    root: absoluteRoot,
    registry,
    includeUntracked: options.includeUntracked,
    include: options.config?.include,
    exclude: [...(options.config?.exclude ?? []), ...(options.exclude ?? [])],
    analyzerFor:
      options.config === undefined
        ? undefined
        : analyzerForPath(options.config, registry),
  });

  const files: FunctionRecordFile[] = [];
  const edges: DependencyEdge[] = [];
  const issues: AnalysisIssue[] = [];
  const unsupported: UnsupportedFile[] = [];
  const failedPaths = new Set<string>();

  for (const discovered of discovery.files) {
    if (!discovered.supported) {
      unsupported.push({
        path: discovered.relativePath,
        language: discovered.language,
      });
      continue;
    }

    const analyzer =
      discovered.analyzerId === null
        ? registry.getForPath(discovered.relativePath)
        : (registry
            .list()
            .find((candidate) => candidate.id === discovered.analyzerId) ??
          registry.getForPath(discovered.relativePath));
    if (analyzer === undefined) continue;

    let text: string;
    try {
      text = readFileSync(discovered.absolutePath, "utf8");
    } catch (error) {
      failedPaths.add(discovered.relativePath);
      issues.push({
        code: "read-error",
        path: discovered.relativePath,
        message: error instanceof Error ? error.message : String(error),
      });
      continue;
    }

    const result = analyzer.analyze(
      {
        absolutePath: discovered.absolutePath,
        relativePath: discovered.relativePath,
        text,
      },
      { root: absoluteRoot },
    );

    files.push(result.file);
    edges.push(...result.edges);
    issues.push(...result.issues);
    if (result.issues.some((issue) => issue.code === "parse-error")) {
      failedPaths.add(discovered.relativePath);
    }
  }

  files.sort((left, right) => left.path.localeCompare(right.path));
  issues.sort(
    (left, right) =>
      left.path.localeCompare(right.path) || left.code.localeCompare(right.code),
  );
  unsupported.sort((left, right) => left.path.localeCompare(right.path));

  const cycles = findCycleComponents(
    files.map((file) => file.path),
    edges,
  );
  const totalPhysicalLoc = files.reduce((total, file) => total + file.physicalLoc, 0);
  const functions = files.reduce((total, file) => total + file.functions.length, 0);
  const complete = failedPaths.size === 0;

  const report: Report = {
    schemaVersion: REPORT_SCHEMA_VERSION,
    tool: { name: "checkcode", version: VERSION },
    project: {
      root: toPosix(absoluteRoot),
      source: discovery.source,
    },
    analyzers: registry
      .list()
      .map(summarizeAnalyzer)
      .sort((left, right) => left.id.localeCompare(right.id)),
    coverage: {
      selectedFiles: discovery.counts.selected,
      analyzedFiles: files.length,
      unsupportedFiles: unsupported.length,
      failedFiles: failedPaths.size,
      excludedFiles: discovery.counts.excluded,
      testFiles: discovery.counts.test,
      generatedFiles: discovery.counts.generated,
      vendorFiles: discovery.counts.vendor,
      complete,
    },
    summary: {
      files: files.length,
      functions,
      cycles: cycles.length,
      issues: issues.length,
      findings: 0,
      totalPhysicalLoc,
    },
    files,
    cycles,
    findings: [],
    exceptions: [],
    issues,
    skipped: {
      excluded: discovery.excluded,
      unsupported,
      directories: discovery.skippedDirectories,
    },
  };

  return { report, complete };
}
