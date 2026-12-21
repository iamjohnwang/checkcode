import type { CycleComponent } from "./cycles.js";
import type { FunctionRecordFile } from "./report.js";

export interface HealthThresholds {
  fileLoc: number;
  complexity: number;
}

export interface HealthMetrics {
  files: number;
  totalPhysicalLoc: number;
  maxFileLoc: number;
  maxComplexity: number | null;
  highComplexityFunctions: number;
  oversizedFiles: number;
  cycles: number;
}

export interface HealthHistoryEntry extends HealthMetrics {
  name: string;
  createdAt: string;
}

export function computeHealth(
  files: readonly FunctionRecordFile[],
  cycles: readonly CycleComponent[],
  thresholds: HealthThresholds,
): HealthMetrics {
  let totalPhysicalLoc = 0;
  let maxFileLoc = 0;
  let maxComplexity: number | null = null;
  let highComplexityFunctions = 0;
  let oversizedFiles = 0;

  for (const file of files) {
    totalPhysicalLoc += file.physicalLoc;
    maxFileLoc = Math.max(maxFileLoc, file.physicalLoc);
    if (file.physicalLoc > thresholds.fileLoc) oversizedFiles += 1;
    for (const fn of file.functions) {
      if (fn.cyclomaticComplexity === null) continue;
      maxComplexity =
        maxComplexity === null
          ? fn.cyclomaticComplexity
          : Math.max(maxComplexity, fn.cyclomaticComplexity);
      if (fn.cyclomaticComplexity >= thresholds.complexity) {
        highComplexityFunctions += 1;
      }
    }
  }

  return {
    files: files.length,
    totalPhysicalLoc,
    maxFileLoc,
    maxComplexity,
    highComplexityFunctions,
    oversizedFiles,
    cycles: cycles.length,
  };
}
