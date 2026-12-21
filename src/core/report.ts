import type {
  AnalysisIssue,
  Analyzer,
  FunctionRecord,
} from "../analyzers/types.js";
import type { CycleComponent } from "./cycles.js";
import type { ExcludedFile, SkippedDirectory } from "./discovery.js";

export const REPORT_SCHEMA_VERSION = "1.0";

export type MetricName = "fileLoc" | "functionLoc" | "complexity" | "dependencyCycle";

export type ExceptionStatus = "applied" | "expired" | "unmatched";

export interface UnsupportedFile {
  path: string;
  language: string | null;
}

export interface AnalyzerSummary {
  id: string;
  version: string;
  languages: readonly string[];
  extensions: readonly string[];
  coverageNote: string;
}

export interface ReportCoverage {
  selectedFiles: number;
  analyzedFiles: number;
  unsupportedFiles: number;
  failedFiles: number;
  excludedFiles: number;
  testFiles: number;
  generatedFiles: number;
  vendorFiles: number;
  complete: boolean;
}

export interface ReportSummary {
  files: number;
  functions: number;
  cycles: number;
  issues: number;
  findings: number;
  totalPhysicalLoc: number;
}

export interface ReportFinding {
  id: string;
  path: string;
  function: string | null;
  metric: MetricName;
  value: number | null;
  threshold: number | null;
  severity: "advisory" | "gate";
}

export interface Report {
  schemaVersion: typeof REPORT_SCHEMA_VERSION;
  tool: {
    name: "checkcode";
    version: string;
  };
  project: {
    root: string;
    source: "git" | "filesystem";
  };
  analyzers: AnalyzerSummary[];
  coverage: ReportCoverage;
  summary: ReportSummary;
  files: FunctionRecordFile[];
  cycles: CycleComponent[];
  findings: ReportFinding[];
  exceptions: ExceptionReport[];
  issues: AnalysisIssue[];
  skipped: {
    excluded: ExcludedFile[];
    unsupported: UnsupportedFile[];
    directories: SkippedDirectory[];
  };
}

export interface ExceptionReport {
  target: string;
  metric: MetricName;
  rationale: string;
  owner: string | null;
  expires: string | null;
  status: ExceptionStatus;
  findingIds: string[];
}

export interface FunctionRecordFile {
  path: string;
  language: string;
  physicalLoc: number;
  functions: FunctionRecord[];
}

export function summarizeAnalyzer(analyzer: Analyzer): AnalyzerSummary {
  return {
    id: analyzer.id,
    version: analyzer.version,
    languages: [...analyzer.languages],
    extensions: [...analyzer.extensions],
    coverageNote: analyzer.coverageNote,
  };
}

export function serializeReport(report: Report): string {
  return JSON.stringify(report, null, 2) + "\n";
}
