export type IssueCode =
  | "parse-error"
  | "read-error"
  | "unsupported-construct"
  | "unresolved-import";

export interface AnalysisIssue {
  code: IssueCode;
  path: string;
  message: string;
  detail?: string;
}

export type FunctionKind =
  | "function-declaration"
  | "function-expression"
  | "arrow-function"
  | "method"
  | "constructor"
  | "getter"
  | "setter";

export interface FunctionRecord {
  identifier: string;
  name: string;
  qualifiedName: string;
  kind: FunctionKind;
  startLine: number;
  endLine: number;
  physicalLoc: number;
  cyclomaticComplexity: number | null;
}

export interface FileRecord {
  path: string;
  language: string;
  physicalLoc: number;
  functions: FunctionRecord[];
}

export type DependencyKind = "import" | "export" | "require" | "dynamic-import";
export type Resolution = "internal" | "external" | "unresolved";

export interface DependencyEdge {
  from: string;
  to: string | null;
  specifier: string;
  kind: DependencyKind;
  resolution: Resolution;
}

export interface FileAnalysis {
  file: FileRecord;
  edges: DependencyEdge[];
  issues: AnalysisIssue[];
}

export interface SourceInput {
  absolutePath: string;
  relativePath: string;
  text: string;
}

export interface AnalyzerMetadata {
  id: string;
  version: string;
  languages: readonly string[];
  extensions: readonly string[];
  coverageNote: string;
}

export interface AnalyzerContext {
  root: string;
}

export interface Analyzer extends AnalyzerMetadata {
  supports(path: string): boolean;
  languageFor(path: string): string | null;
  analyze(input: SourceInput, context: AnalyzerContext): FileAnalysis;
}

export interface AnalyzerClassification {
  language: string | null;
  analyzer: Analyzer | null;
  supported: boolean;
}
