import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

export interface ProjectRoot {
  root: string;
  configPath: string | null;
}

export function resolveProjectRoot(start: string): ProjectRoot {
  let current = resolve(start);
  while (true) {
    const configPath = join(current, ".checkcode", "config.yaml");
    if (existsSync(configPath)) {
      return { root: current, configPath };
    }
    const parent = dirname(current);
    if (parent === current) {
      return { root: resolve(start), configPath: null };
    }
    current = parent;
  }
}
