import type { ProjectConfig } from "../config/config.js";
import type { MetricName, Report, ReportFinding } from "../core/report.js";
import {
  applyExceptions,
  type PolicyException,
} from "./exceptions.js";

export interface PolicyEvaluation {
  report: Report;
  gateViolations: number;
}

function severity(
  config: ProjectConfig,
  metric: MetricName,
): "advisory" | "gate" {
  return config.gate.enabled && config.gate.metrics.includes(metric)
    ? "gate"
    : "advisory";
}

export function evaluatePolicy(
  report: Report,
  config: ProjectConfig,
  exceptions: readonly PolicyException[] = [],
  now: Date = new Date(),
): PolicyEvaluation {
  const findings: ReportFinding[] = [];

  for (const file of report.files) {
    if (file.physicalLoc > config.thresholds.fileLoc) {
      findings.push({
        id: `fileLoc:${file.path}`,
        path: file.path,
        function: null,
        metric: "fileLoc",
        value: file.physicalLoc,
        threshold: config.thresholds.fileLoc,
        severity: severity(config, "fileLoc"),
      });
    }

    for (const fn of file.functions) {
      if (fn.physicalLoc > config.thresholds.functionLoc) {
        findings.push({
          id: `functionLoc:${file.path}:${fn.identifier}`,
          path: file.path,
          function: fn.identifier,
          metric: "functionLoc",
          value: fn.physicalLoc,
          threshold: config.thresholds.functionLoc,
          severity: severity(config, "functionLoc"),
        });
      }
      if (
        fn.cyclomaticComplexity !== null &&
        fn.cyclomaticComplexity >= config.thresholds.complexity
      ) {
        findings.push({
          id: `complexity:${file.path}:${fn.identifier}`,
          path: file.path,
          function: fn.identifier,
          metric: "complexity",
          value: fn.cyclomaticComplexity,
          threshold: config.thresholds.complexity,
          severity: severity(config, "complexity"),
        });
      }
    }
  }

  if (config.thresholds.dependencyCycle) {
    for (const cycle of report.cycles) {
      findings.push({
        id: `dependencyCycle:${cycle.members.join("|")}`,
        path: cycle.members[0] ?? "",
        function: null,
        metric: "dependencyCycle",
        value: cycle.members.length,
        threshold: null,
        severity: severity(config, "dependencyCycle"),
      });
    }
  }

  findings.sort(
    (left, right) =>
      left.path.localeCompare(right.path) ||
      left.metric.localeCompare(right.metric) ||
      (left.function ?? "").localeCompare(right.function ?? ""),
  );

  const excepted = applyExceptions(findings, exceptions, now);
  const updatedReport: Report = {
    ...report,
    findings: excepted.findings,
    exceptions: excepted.reports,
    summary: { ...report.summary, findings: excepted.findings.length },
  };

  return {
    report: updatedReport,
    gateViolations: excepted.findings.filter(
      (finding) => finding.severity === "gate",
    ).length,
  };
}
