import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import type { AnalyzerRegistry } from "../analyzers/registry.js";
import {
  defaultConfig,
  loadConfig,
  type ProjectConfig,
} from "../config/config.js";
import { loadExceptions, type PolicyException } from "../policy/exceptions.js";
import { resolveProjectRoot } from "../project/root.js";

export interface ProjectContext {
  root: string;
  configPath: string | null;
  config: ProjectConfig;
  exceptions: PolicyException[];
}

export function loadProjectContext(
  start: string,
  registry: AnalyzerRegistry,
): ProjectContext {
  const resolved = resolveProjectRoot(start);
  const config =
    resolved.configPath === null
      ? defaultConfig()
      : loadConfig(resolved.configPath, registry);
  const exceptionsPath =
    resolved.configPath === null
      ? null
      : join(dirname(resolved.configPath), "exceptions.yaml");
  return {
    root: resolved.root,
    configPath: resolved.configPath,
    config,
    exceptions:
      exceptionsPath !== null && existsSync(exceptionsPath)
        ? loadExceptions(exceptionsPath)
        : [],
  };
}
