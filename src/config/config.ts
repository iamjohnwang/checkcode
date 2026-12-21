import { readFileSync } from "node:fs";
import { minimatch } from "minimatch";
import { parse } from "yaml";
import type { Analyzer } from "../analyzers/types.js";
import type { AnalyzerRegistry } from "../analyzers/registry.js";

export type GateMetric = "fileLoc" | "functionLoc" | "complexity" | "dependencyCycle";

export const ALL_GATE_METRICS: readonly GateMetric[] = [
  "fileLoc",
  "functionLoc",
  "complexity",
  "dependencyCycle",
];

export interface Thresholds {
  fileLoc: number;
  functionLoc: number;
  complexity: number;
  dependencyCycle: boolean;
}

export interface GateConfig {
  enabled: boolean;
  metrics: readonly GateMetric[];
}

export interface AnalyzerMapping {
  id: string;
  include: readonly string[];
}

export interface ProjectConfig {
  schemaVersion: 1;
  include: readonly string[];
  exclude: readonly string[];
  analyzers: readonly AnalyzerMapping[];
  thresholds: Thresholds;
  gate: GateConfig;
}

export function defaultConfig(): ProjectConfig {
  return {
    schemaVersion: 1,
    include: ["**/*"],
    exclude: [],
    analyzers: [],
    thresholds: {
      fileLoc: 800,
      functionLoc: 80,
      complexity: 25,
      dependencyCycle: true,
    },
    gate: {
      enabled: false,
      metrics: [...ALL_GATE_METRICS],
    },
  };
}

export class ConfigError extends Error {
  constructor(
    public readonly field: string,
    message: string,
  ) {
    super(`${field}: ${message}`);
    this.name = "ConfigError";
  }
}

function record(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ConfigError(field, "expected a mapping");
  }
  return value as Record<string, unknown>;
}

function strings(
  value: unknown,
  field: string,
  fallback: readonly string[],
): string[] {
  if (value === undefined) return [...fallback];
  if (
    !Array.isArray(value) ||
    value.some((item) => typeof item !== "string" || item.length === 0)
  ) {
    throw new ConfigError(field, "expected an array of non-empty strings");
  }
  return [...value] as string[];
}

function positiveInteger(value: unknown, field: string, fallback: number): number {
  if (value === undefined) return fallback;
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new ConfigError(field, "expected a positive integer");
  }
  return value;
}

function booleanValue(value: unknown, field: string, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  if (typeof value !== "boolean") {
    throw new ConfigError(field, "expected true or false");
  }
  return value;
}

function parseAnalyzers(
  value: unknown,
  registry: AnalyzerRegistry,
): AnalyzerMapping[] {
  if (value === undefined) return [];
  const mappings = record(value, "analyzers");
  const known = new Set(registry.list().map((analyzer) => analyzer.id));
  const result: AnalyzerMapping[] = [];

  for (const [id, raw] of Object.entries(mappings)) {
    if (!known.has(id)) {
      throw new ConfigError(`analyzers.${id}`, "unknown analyzer");
    }
    const entry = raw === null ? {} : record(raw, `analyzers.${id}`);
    result.push({
      id,
      include: strings(entry.include, `analyzers.${id}.include`, []),
    });
  }

  return result;
}

function parseGateMetrics(value: unknown, field: string): GateMetric[] {
  if (value === undefined) return [...ALL_GATE_METRICS];
  if (!Array.isArray(value)) {
    throw new ConfigError(field, "expected an array of metric names");
  }
  const allowed = new Set<string>(ALL_GATE_METRICS);
  const result: GateMetric[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !allowed.has(item)) {
      throw new ConfigError(
        field,
        `unknown metric '${String(item)}'; expected one of ${ALL_GATE_METRICS.join(", ")}`,
      );
    }
    result.push(item as GateMetric);
  }
  return result;
}

export function loadConfig(
  configPath: string,
  registry: AnalyzerRegistry,
): ProjectConfig {
  let document: unknown;
  try {
    document = parse(readFileSync(configPath, "utf8"));
  } catch (error) {
    throw new ConfigError(
      "config.yaml",
      `invalid YAML: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const root = record(document, "config.yaml");
  if (root.schemaVersion !== undefined && root.schemaVersion !== 1) {
    throw new ConfigError("schemaVersion", "expected 1");
  }

  const thresholdsValue =
    root.thresholds === undefined ? {} : record(root.thresholds, "thresholds");
  const gateValue = root.gate === undefined ? {} : record(root.gate, "gate");

  return {
    schemaVersion: 1,
    include: strings(root.include, "include", ["**/*"]),
    exclude: strings(root.exclude, "exclude", []),
    analyzers: parseAnalyzers(root.analyzers, registry),
    thresholds: {
      fileLoc: positiveInteger(thresholdsValue.fileLoc, "thresholds.fileLoc", 800),
      functionLoc: positiveInteger(
        thresholdsValue.functionLoc,
        "thresholds.functionLoc",
        80,
      ),
      complexity: positiveInteger(
        thresholdsValue.complexity,
        "thresholds.complexity",
        25,
      ),
      dependencyCycle: booleanValue(
        thresholdsValue.dependencyCycle,
        "thresholds.dependencyCycle",
        true,
      ),
    },
    gate: {
      enabled: booleanValue(gateValue.enabled, "gate.enabled", false),
      metrics: parseGateMetrics(gateValue.metrics, "gate.metrics"),
    },
  };
}

export function analyzerForPath(
  config: ProjectConfig,
  registry: AnalyzerRegistry,
): (path: string) => Analyzer | undefined {
  return (path: string): Analyzer | undefined => {
    for (const mapping of config.analyzers) {
      const matches =
        mapping.include.length === 0 ||
        mapping.include.some((pattern) => minimatch(path, pattern, { dot: true }));
      if (matches) {
        return registry.list().find((analyzer) => analyzer.id === mapping.id);
      }
    }
    return undefined;
  };
}
