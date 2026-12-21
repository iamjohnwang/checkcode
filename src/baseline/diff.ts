import { defaultConfig, type ProjectConfig } from "../config/config.js";
import type {
  FunctionRecordFile,
  Report,
  ReportCoverage,
  ReportFinding,
} from "../core/report.js";
import { evaluatePolicy } from "../policy/evaluate.js";
import type { PolicyException } from "../policy/exceptions.js";
import { BaselineError } from "./errors.js";
import {
  configFingerprint,
  type GitState,
  type Snapshot,
} from "./snapshot.js";

export type DiffMetric = "fileLoc" | "functionLoc" | "complexity";

export interface DiffMetricChange {
  metric: DiffMetric;
  path: string;
  function: string | null;
  before: number | null;
  after: number | null;
  absoluteDelta: number | null;
  relativeDelta: number | null;
  direction: "worsened" | "improved";
}

export interface DiffFinding {
  id: string;
  metric: string;
  path: string;
  function: string | null;
  beforeValue: number | null;
  afterValue: number | null;
  threshold: number | null;
}

export interface DiffReport {
  schemaVersion: "1.0";
  baseline: {
    name: string;
    createdAt: string;
    commit: string | null;
  };
  current: GitState | null;
  summary: {
    filesAdded: number;
    filesRemoved: number;
    functionsAdded: number;
    functionsRemoved: number;
    findingsNew: number;
    findingsResolved: number;
    findingsWorsening: number;
    findingsImproving: number;
    cyclesAdded: number;
    cyclesRemoved: number;
    coverageChanged: boolean;
  };
  files: {
    added: string[];
    removed: string[];
  };
  metrics: DiffMetricChange[];
  findings: {
    new: DiffFinding[];
    resolved: DiffFinding[];
    worsening: DiffFinding[];
    improving: DiffFinding[];
  };
  cycles: {
    added: string[][];
    removed: string[][];
  };
  coverage: {
    before: ReportCoverage;
    after: ReportCoverage;
  };
}

export function relativeDelta(
  before: number | null,
  after: number | null,
): number | null {
  if (before === null || after === null || before === 0) return null;
  return (after - before) / before;
}

function findingKey(finding: ReportFinding): string {
  return `${finding.metric}|${finding.path}|${finding.function ?? ""}`;
}

function toDiffFinding(finding: ReportFinding): DiffFinding {
  return {
    id: finding.id,
    metric: finding.metric,
    path: finding.path,
    function: finding.function,
    beforeValue: null,
    afterValue: finding.value,
    threshold: finding.threshold,
  };
}

function reportFromSnapshot(snapshot: Snapshot): Report {
  const files = snapshot.comparable.files;
  const functions = files.reduce((total, file) => total + file.functions.length, 0);
  const totalPhysicalLoc = files.reduce((total, file) => total + file.physicalLoc, 0);
  return {
    schemaVersion: "1.0",
    tool: snapshot.meta.tool,
    project: { root: ".", source: snapshot.meta.source },
    analyzers: snapshot.meta.analyzers,
    coverage: snapshot.meta.coverage,
    summary: {
      files: files.length,
      functions,
      cycles: snapshot.comparable.cycles.length,
      issues: snapshot.comparable.issues.length,
      findings: snapshot.meta.findings.length,
      totalPhysicalLoc,
    },
    files,
    cycles: snapshot.comparable.cycles,
    findings: snapshot.meta.findings,
    exceptions: [],
    issues: snapshot.comparable.issues,
    skipped: { excluded: [], unsupported: [], directories: [] },
  };
}

export function assertCompatible(
  snapshot: Snapshot,
  currentReport: Report,
  config: ProjectConfig | undefined,
  baselineName: string,
): void {
  const messages: string[] = [];
  const baselineAnalyzers = snapshot.meta.analyzers
    .map((analyzer) => `${analyzer.id}@${analyzer.version}`)
    .sort()
    .join("|");
  const currentAnalyzers = currentReport.analyzers
    .map((analyzer) => `${analyzer.id}@${analyzer.version}`)
    .sort()
    .join("|");
  if (baselineAnalyzers !== currentAnalyzers) {
    messages.push("analyzer versions changed");
  }
  if (snapshot.comparable.configFingerprint !== configFingerprint(config)) {
    messages.push("analysis configuration changed");
  }
  if (messages.length > 0) {
    throw new BaselineError(
      `Baseline '${baselineName}' is incompatible: ${messages.join("; ")}.`,
    );
  }
}

export interface BuildDiffOptions {
  baselineName: string;
  config: ProjectConfig | undefined;
  exceptions?: readonly PolicyException[];
  currentGit: GitState | null;
  now?: Date;
}

export function buildDiff(
  snapshot: Snapshot,
  currentReport: Report,
  options: BuildDiffOptions,
): DiffReport {
  assertCompatible(snapshot, currentReport, options.config, options.baselineName);

  const baselineReport = reportFromSnapshot(snapshot);
  const now = options.now ?? new Date();
  const exceptions = options.exceptions ?? [];
  const baselineFindings = evaluatePolicy(
    baselineReport,
    options.config ?? defaultConfig(),
    exceptions,
    now,
  ).report.findings;
  const currentFindings = evaluatePolicy(
    currentReport,
    options.config ?? defaultConfig(),
    exceptions,
    now,
  ).report.findings;

  const baselineFiles = new Map(snapshot.comparable.files.map((file) => [file.path, file]));
  const currentFiles = new Map(currentReport.files.map((file) => [file.path, file]));
  const filesAdded = [...currentFiles.keys()]
    .filter((path) => !baselineFiles.has(path))
    .sort();
  const filesRemoved = [...baselineFiles.keys()]
    .filter((path) => !currentFiles.has(path))
    .sort();

  const metrics: DiffMetricChange[] = [];
  let functionsAdded = filesAdded.reduce(
    (total, path) => total + (currentFiles.get(path)?.functions.length ?? 0),
    0,
  );
  let functionsRemoved = filesRemoved.reduce(
    (total, path) => total + (baselineFiles.get(path)?.functions.length ?? 0),
    0,
  );

  for (const [path, current] of currentFiles) {
    const baseline = baselineFiles.get(path);
    if (baseline === undefined) continue;
    if (baseline.physicalLoc !== current.physicalLoc) {
      metrics.push(metricChange("fileLoc", path, null, baseline.physicalLoc, current.physicalLoc));
    }
    const baselineFunctions = new Map(
      baseline.functions.map((fn) => [fn.identifier, fn]),
    );
    const currentFunctions = new Map(
      current.functions.map((fn) => [fn.identifier, fn]),
    );
    for (const [identifier, currentFn] of currentFunctions) {
      const previous = baselineFunctions.get(identifier);
      if (previous === undefined) {
        functionsAdded += 1;
        continue;
      }
      if (previous.physicalLoc !== currentFn.physicalLoc) {
        metrics.push(
          metricChange("functionLoc", path, identifier, previous.physicalLoc, currentFn.physicalLoc),
        );
      }
      if (
        previous.cyclomaticComplexity !== null &&
        currentFn.cyclomaticComplexity !== null &&
        previous.cyclomaticComplexity !== currentFn.cyclomaticComplexity
      ) {
        metrics.push(
          metricChange(
            "complexity",
            path,
            identifier,
            previous.cyclomaticComplexity,
            currentFn.cyclomaticComplexity,
          ),
        );
      }
    }
    for (const identifier of baselineFunctions.keys()) {
      if (!currentFunctions.has(identifier)) functionsRemoved += 1;
    }
  }

  const baselineByKey = new Map(
    baselineFindings.map((finding) => [findingKey(finding), finding]),
  );
  const currentByKey = new Map(
    currentFindings.map((finding) => [findingKey(finding), finding]),
  );

  const newFindings: DiffFinding[] = [];
  const resolvedFindings: DiffFinding[] = [];
  const worseningFindings: DiffFinding[] = [];
  const improvingFindings: DiffFinding[] = [];

  for (const [key, currentFinding] of currentByKey) {
    const previous = baselineByKey.get(key);
    if (previous === undefined) {
      newFindings.push(toDiffFinding(currentFinding));
      continue;
    }
    if (
      previous.value !== null &&
      currentFinding.value !== null &&
      previous.value !== currentFinding.value
    ) {
      const diff = toDiffFinding(currentFinding);
      diff.beforeValue = previous.value;
      if (currentFinding.value > previous.value) {
        worseningFindings.push(diff);
      } else {
        improvingFindings.push(diff);
      }
    }
  }
  for (const [key, finding] of baselineByKey) {
    if (!currentByKey.has(key)) {
      resolvedFindings.push({
        ...toDiffFinding(finding),
        beforeValue: finding.value,
        afterValue: null,
      });
    }
  }

  const baselineCycles = new Set(
    snapshot.comparable.cycles.map((cycle) => cycle.members.join("|")),
  );
  const currentCycles = new Set(
    currentReport.cycles.map((cycle) => cycle.members.join("|")),
  );
  const cyclesAdded = currentReport.cycles
    .filter((cycle) => !baselineCycles.has(cycle.members.join("|")))
    .map((cycle) => cycle.members);
  const cyclesRemoved = snapshot.comparable.cycles
    .filter((cycle) => !currentCycles.has(cycle.members.join("|")))
    .map((cycle) => cycle.members);

  const coverageChanged =
    JSON.stringify(snapshot.meta.coverage) !== JSON.stringify(currentReport.coverage);

  return {
    schemaVersion: "1.0",
    baseline: {
      name: options.baselineName,
      createdAt: snapshot.meta.createdAt,
      commit: snapshot.meta.git?.commit ?? null,
    },
    current: options.currentGit,
    summary: {
      filesAdded: filesAdded.length,
      filesRemoved: filesRemoved.length,
      functionsAdded,
      functionsRemoved,
      findingsNew: newFindings.length,
      findingsResolved: resolvedFindings.length,
      findingsWorsening: worseningFindings.length,
      findingsImproving: improvingFindings.length,
      cyclesAdded: cyclesAdded.length,
      cyclesRemoved: cyclesRemoved.length,
      coverageChanged,
    },
    files: { added: filesAdded, removed: filesRemoved },
    metrics,
    findings: {
      new: newFindings,
      resolved: resolvedFindings,
      worsening: worseningFindings,
      improving: improvingFindings,
    },
    cycles: { added: cyclesAdded, removed: cyclesRemoved },
    coverage: {
      before: snapshot.meta.coverage,
      after: currentReport.coverage,
    },
  };
}

function metricChange(
  metric: DiffMetric,
  path: string,
  fn: string | null,
  before: number | null,
  after: number | null,
): DiffMetricChange {
  const absoluteDelta =
    before === null || after === null ? null : after - before;
  return {
    metric,
    path,
    function: fn,
    before,
    after,
    absoluteDelta,
    relativeDelta: relativeDelta(before, after),
    direction: (absoluteDelta ?? 0) > 0 ? "worsened" : "improved",
  };
}

