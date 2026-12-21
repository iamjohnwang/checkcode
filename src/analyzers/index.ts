import { AnalyzerRegistry } from "./registry.js";
import { createTypescriptAnalyzer } from "./typescript.js";

export { AnalyzerRegistry, inferLanguage } from "./registry.js";
export type {
  AnalysisIssue,
  Analyzer,
  AnalyzerClassification,
  AnalyzerMetadata,
  DependencyEdge,
  DependencyKind,
  FileAnalysis,
  FileRecord,
  FunctionKind,
  FunctionRecord,
  IssueCode,
  Resolution,
  SourceInput,
} from "./types.js";

export function createDefaultRegistry(): AnalyzerRegistry {
  const registry = new AnalyzerRegistry();
  registry.register(createTypescriptAnalyzer());
  return registry;
}
