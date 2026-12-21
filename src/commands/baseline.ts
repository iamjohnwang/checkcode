import { existsSync } from "node:fs";
import { relative } from "node:path";
import type { Command } from "commander";
import { createDefaultRegistry } from "../analyzers/index.js";
import { BaselineError } from "../baseline/errors.js";
import { saveBaseline } from "../baseline/save.js";
import { baselineDir, listSnapshots } from "../baseline/store.js";
import type { CliContext } from "./context.js";
import { loadProjectContext } from "./shared.js";

interface SaveOptions {
  root?: string;
  replace?: boolean;
  untracked?: boolean;
  exclude: string[];
}

interface ListOptions {
  root?: string;
}

function collect(value: string, previous: string[]): string[] {
  return [...previous, value];
}

function toPosix(path: string): string {
  return path.split("\\").join("/");
}

export function registerBaselineCommand(program: Command, context: CliContext): void {
  const baseline = program
    .command("baseline")
    .description("Save and list immutable metric baselines");

  baseline
    .command("save <name>")
    .description("Scan the project and save a named baseline")
    .option("--root <path>", "start directory for project root resolution")
    .option("--replace", "replace an existing baseline with the same name")
    .option("--untracked", "include untracked files in Git repositories")
    .option("--exclude <glob>", "exclude a glob (repeatable)", collect, [])
    .action((name: string, options: SaveOptions) => {
      const registry = createDefaultRegistry();
      const project = loadProjectContext(options.root ?? process.cwd(), registry);
      if (
        existsSync(baselineDir(project.root, name)) &&
        options.replace !== true
      ) {
        context.io.stderr(
          `Baseline '${name}' already exists; use --replace to refresh it or choose another name.\n`,
        );
        context.exitCode = 2;
        return;
      }

      try {
        const result = saveBaseline(project, name, {
          registry,
          includeUntracked: options.untracked === true,
          exclude: options.exclude,
          replace: options.replace === true,
          warn: (message) => context.io.stderr(message),
        });
        context.io.stdout(
          `Saved baseline '${name}' to ${toPosix(relative(project.root, result.target))}\n`,
        );
      } catch (error) {
        if (error instanceof BaselineError) {
          context.io.stderr(`${error.message}\n`);
          context.exitCode = 2;
          return;
        }
        throw error;
      }
    });

  baseline
    .command("list")
    .description("List saved baselines")
    .option("--root <path>", "start directory for project root resolution")
    .action((options: ListOptions) => {
      const registry = createDefaultRegistry();
      const project = loadProjectContext(options.root ?? process.cwd(), registry);
      const items = listSnapshots(project.root);
      if (items.length === 0) {
        context.io.stdout("No baselines found.\n");
        return;
      }
      for (const item of items) {
        context.io.stdout(
          `${item.name}\t${item.createdAt}\t${item.files} file(s)\t${item.complete ? "complete" : "incomplete"}\tprevious=${item.previous ?? "-"}\n`,
        );
      }
    });
}
