import { readFileSync } from "node:fs";
import { minimatch } from "minimatch";
import { parse } from "yaml";
import { ConfigError } from "../config/config.js";
import type {
  ExceptionReport,
  MetricName,
  ReportFinding,
} from "../core/report.js";

const METRICS: readonly MetricName[] = [
  "fileLoc",
  "functionLoc",
  "complexity",
  "dependencyCycle",
];

export interface PolicyException {
  target: string;
  metric: MetricName;
  function?: string;
  rationale: string;
  expires?: string;
  owner?: string;
}

function record(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ConfigError(field, "expected a mapping");
  }
  return value as Record<string, unknown>;
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new ConfigError(field, "expected a non-empty string");
  }
  return value;
}

function optionalString(value: unknown, field: string): string | undefined {
  if (value === undefined) return undefined;
  return requiredString(value, field);
}

function metricValue(value: unknown, field: string): MetricName {
  if (typeof value !== "string" || !METRICS.includes(value as MetricName)) {
    throw new ConfigError(
      field,
      `unknown metric '${String(value)}'; expected one of ${METRICS.join(", ")}`,
    );
  }
  return value as MetricName;
}

function expiryValue(value: unknown, field: string): string | undefined {
  const expires = optionalString(value, field);
  if (expires === undefined) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expires) || Number.isNaN(Date.parse(expires))) {
    throw new ConfigError(field, "expected a date in YYYY-MM-DD format");
  }
  return expires;
}

export function loadExceptions(exceptionsPath: string): PolicyException[] {
  let document: unknown;
  try {
    document = parse(readFileSync(exceptionsPath, "utf8"));
  } catch (error) {
    throw new ConfigError(
      "exceptions.yaml",
      `invalid YAML: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const root = record(document ?? {}, "exceptions.yaml");
  const entries = root.exceptions;
  if (entries === undefined) return [];
  if (!Array.isArray(entries)) {
    throw new ConfigError("exceptions", "expected an array");
  }

  return entries.map((raw, index) => {
    const field = `exceptions[${index}]`;
    const entry = record(raw, field);
    return {
      target: requiredString(entry.target, `${field}.target`),
      metric: metricValue(entry.metric, `${field}.metric`),
      function: optionalString(entry.function, `${field}.function`),
      rationale: requiredString(entry.rationale, `${field}.rationale`),
      expires: expiryValue(entry.expires, `${field}.expires`),
      owner: optionalString(entry.owner, `${field}.owner`),
    };
  });
}

function matchesTarget(finding: ReportFinding, target: string): boolean {
  return finding.path === target || minimatch(finding.path, target, { dot: true });
}

export function applyExceptions(
  findings: readonly ReportFinding[],
  exceptions: readonly PolicyException[],
  now: Date = new Date(),
): { findings: ReportFinding[]; reports: ExceptionReport[] } {
  const updated = findings.map((finding) => ({ ...finding }));
  const reports: ExceptionReport[] = [];

  for (const exception of exceptions) {
    const matching = updated.filter(
      (finding) =>
        finding.metric === exception.metric &&
        matchesTarget(finding, exception.target) &&
        (exception.function === undefined || finding.function === exception.function),
    );
    const expired =
      exception.expires !== undefined &&
      Date.parse(`${exception.expires}T23:59:59.999Z`) < now.getTime();

    if (expired) {
      reports.push({
        target: exception.target,
        metric: exception.metric,
        rationale: exception.rationale,
        owner: exception.owner ?? null,
        expires: exception.expires ?? null,
        status: "expired",
        findingIds: matching.map((finding) => finding.id),
      });
      continue;
    }

    if (matching.length === 0) {
      reports.push({
        target: exception.target,
        metric: exception.metric,
        rationale: exception.rationale,
        owner: exception.owner ?? null,
        expires: exception.expires ?? null,
        status: "unmatched",
        findingIds: [],
      });
      continue;
    }

    for (const finding of matching) {
      finding.severity = "advisory";
    }
    reports.push({
      target: exception.target,
      metric: exception.metric,
      rationale: exception.rationale,
      owner: exception.owner ?? null,
      expires: exception.expires ?? null,
      status: "applied",
      findingIds: matching.map((finding) => finding.id),
    });
  }

  return { findings: updated, reports };
}
