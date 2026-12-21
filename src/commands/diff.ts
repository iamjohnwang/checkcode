import type { Command } from "commander";
import { createDefaultRegistry } from "../analyzers/index.js";
import { buildDiff } from "../baseline/diff.js";
import { renderDiffMarkdown } from "../baseline/diff-markdown.js";
import { loadSnapshot, readGitState } from "../baseline/store.js";
import { scanProject } from "../core/scan.js";
import type { CliContext } from "./context.js";
import { writeAtomic } from "./output.js";
import { loadProjectContext } from "./shared.js";

interface DiffOptions {
  baseline: string;
  format: string;
  out?: string;
  root?: string;
  untracked?: boolean;
  exclude: string[];
}

function collect(value: string, previous: string[]): string[] {
  return [...previous, value];
}

export function registerDiffCommand(program: Command, context: CliContext): void {
  program
    .command("diff")
    .description("Compare current metrics with a saved baseline")
    .requiredOption("--baseline <name>", "baseline name to compare against")
    .option("--format <format>", "output format: json or markdown", "markdown")
    .option("--out <path>", "write the diff to a file instead of stdout")
    .option("--root <path>", "start directory for project root resolution")
    .option("--untracked", "include untracked files in Git repositories")
    .option("--exclude <glob>", "exclude a glob (repeatable)", collect, [])
    .action((options: DiffOptions) => {
      if (options.format !== "json" && options.format !== "markdown") {
        context.io.stderr(
          `Unknown format '${options.format}'. Use json or markdown.\n`,
        );
        context.exitCode = 2;
        return;
      }

      const registry = createDefaultRegistry();
      const project = loadProjectContext(options.root ?? process.cwd(), registry);
      const snapshot = loadSnapshot(project.root, options.baseline);
      const outcome = scanProject({
        root: project.root,
        registry,
        config: project.config,
        includeUntracked: options.untracked === true,
        exclude: options.exclude,
      });
      if (!outcome.complete) {
        context.io.stderr(
          `Analysis incomplete: ${outcome.report.coverage.failedFiles} file(s) failed; refusing to compare.\n`,
        );
        context.exitCode = 2;
        return;
      }

      const diff = buildDiff(snapshot, outcome.report, {
        baselineName: options.baseline,
        config: project.config,
        exceptions: project.exceptions,
        currentGit: readGitState(project.root),
      });
      const output =
        options.format === "json"
          ? JSON.stringify(diff, null, 2) + "\n"
          : renderDiffMarkdown(diff);

      if (options.out !== undefined) {
        writeAtomic(options.out, output);
      } else {
        context.io.stdout(output);
      }
    });
}
