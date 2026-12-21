import { createHash } from "node:crypto";
import type { AnalysisIssue } from "../analyzers/types.js";
import type { ProjectConfig } from "../config/config.js";
import type { CycleComponent } from "../core/cycles.js";
import type {
  AnalyzerSummary,
  FunctionRecordFile,
  Report,
  ReportCoverage,
  ReportFinding,
} from "../core/report.js";
import { BaselineError } from "./errors.js";

export const SNAPSHOT_SCHEMA_VERSION = "1.0";

export interface GitState {
  commit: string | null;
  branch: string | null;
  dirty: boolean;
}

export interface SnapshotMeta {
  tool: { name: "checkcode"; version: string };
  createdAt: string;
  source: "git" | "filesystem";
  git: GitState | null;
  analyzers: AnalyzerSummary[];
  coverage: ReportCoverage;
  findings: ReportFinding[];
  previous: string | null;
}

export interface ComparableSnapshot {
  configFingerprint: string;
  files: FunctionRecordFile[];
  cycles: CycleComponent[];
  issues: AnalysisIssue[];
}

export interface Snapshot {
  schemaVersion: "1.0";
  meta: SnapshotMeta;
  comparable: ComparableSnapshot;
}

export function configFingerprint(config?: ProjectConfig): string {
  const analyzers = (config?.analyzers ?? [])
    .map((mapping) => ({
      id: mapping.id,
      include: [...mapping.include].sort(),
    }))
    .sort((left, right) => left.id.localeCompare(right.id));
  const relevant = {
    include: [...(config?.include ?? ["**/*"])].sort(),
    exclude: [...(config?.exclude ?? [])].sort(),
    analyzers,
  };
  return createHash("sha256").update(JSON.stringify(relevant)).digest("hex");
}

export function createSnapshot(
  report: Report,
  config: ProjectConfig | undefined,
  git: GitState | null,
  now: Date = new Date(),
  previous: string | null = null,
): Snapshot {
  return {
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    meta: {
      tool: report.tool,
      createdAt: now.toISOString(),
      source: report.project.source,
      git,
      analyzers: report.analyzers,
      coverage: report.coverage,
      findings: report.findings,
      previous,
    },
    comparable: {
      configFingerprint: configFingerprint(config),
      files: report.files,
      cycles: report.cycles,
      issues: report.issues,
    },
  };
}

export function serializeSnapshot(snapshot: Snapshot): string {
  return JSON.stringify(snapshot, null, 2) + "\n";
}

function record(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new BaselineError(`${field}: expected an object`);
  }
  return value as Record<string, unknown>;
}

function array(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new BaselineError(`${field}: expected an array`);
  }
  return value;
}

function string(value: unknown, field: string): string {
  if (typeof value !== "string") {
    throw new BaselineError(`${field}: expected a string`);
  }
  return value;
}

export function parseSnapshot(text: string): Snapshot {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch (error) {
    throw new BaselineError(
      `Invalid snapshot JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const root = record(document, "snapshot");
  if (root.schemaVersion !== SNAPSHOT_SCHEMA_VERSION) {
    throw new BaselineError(
      `snapshot.schemaVersion: expected ${SNAPSHOT_SCHEMA_VERSION}`,
    );
  }

  const meta = record(root.meta, "snapshot.meta");
  const comparable = record(root.comparable, "snapshot.comparable");
  string(meta.createdAt, "snapshot.meta.createdAt");
  string(comparable.configFingerprint, "snapshot.comparable.configFingerprint");
  array(meta.analyzers, "snapshot.meta.analyzers");
  array(meta.findings, "snapshot.meta.findings");
  record(meta.coverage, "snapshot.meta.coverage");
  record(meta.tool, "snapshot.meta.tool");
  for (const field of ["previous"] as const) {
    if (
      meta[field] !== null &&
      meta[field] !== undefined &&
      typeof meta[field] !== "string"
    ) {
      throw new BaselineError(
        `snapshot.meta.${field}: expected a string or null`,
      );
    }
  }

  const files = array(comparable.files, "snapshot.comparable.files");
  for (const [index, raw] of files.entries()) {
    const file = record(raw, `snapshot.comparable.files[${index}]`);
    string(file.path, `snapshot.comparable.files[${index}].path`);
    if (typeof file.physicalLoc !== "number") {
      throw new BaselineError(
        `snapshot.comparable.files[${index}].physicalLoc: expected a number`,
      );
    }
    array(file.functions, `snapshot.comparable.files[${index}].functions`);
  }

  array(comparable.cycles, "snapshot.comparable.cycles");
  array(comparable.issues, "snapshot.comparable.issues");

  return document as Snapshot;
}
