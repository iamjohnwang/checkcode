import { dirname, join, relative, resolve } from "node:path";
import type { Command } from "commander";
import { createDefaultRegistry } from "../analyzers/index.js";
import { renderMarkdown, renderSummaryMarkdown } from "../core/markdown.js";
import { serializeReport } from "../core/report.js";
import { scanProject } from "../core/scan.js";
import { evaluatePolicy } from "../policy/evaluate.js";
import type { CliContext } from "./context.js";
import { writeAtomic } from "./output.js";
import { loadProjectContext } from "./shared.js";

interface ScanOptions {
  format: string;
  out?: string;
  root?: string;
  untracked?: boolean;
  exclude: string[];
}

function collect(value: string, previous: string[]): string[] {
  return [...previous, value];
}

function toPosix(path: string): string {
  return path.split("\\").join("/");
}

export function registerScanCommand(program: Command, context: CliContext): void {
  program
    .command("scan")
    .description("Analyze source and print a structural report")
    .option(
      "--format <format>",
      "output format: both, json, summary or markdown",
      "both",
    )
    .option("--out <path>", "write the report to a file instead of stdout")
    .option("--root <path>", "start directory for project root resolution")
    .option("--untracked", "include untracked files in Git repositories")
    .option("--exclude <glob>", "exclude a glob (repeatable)", collect, [])
    .action((options: ScanOptions) => {
      if (
        options.format !== "both" &&
        options.format !== "json" &&
        options.format !== "summary" &&
        options.format !== "markdown"
      ) {
        context.io.stderr(
          `Unknown format '${options.format}'. Use both, json, summary or markdown.\n`,
        );
        context.exitCode = 2;
        return;
      }

      const registry = createDefaultRegistry();
      const project = loadProjectContext(options.root ?? process.cwd(), registry);
      const outcome = scanProject({
        root: project.root,
        registry,
        config: project.config,
        includeUntracked: options.untracked === true,
        exclude: options.exclude,
      });
      const evaluation = evaluatePolicy(
        outcome.report,
        project.config,
        project.exceptions,
      );
      if (options.format === "both") {
        const jsonPath =
          options.out !== undefined
            ? resolve(options.out)
            : join(project.root, ".checkcode", "reports", "report.json");
        const summaryPath =
          options.out !== undefined
            ? jsonPath.endsWith(".json")
              ? `${jsonPath.slice(0, -".json".length)}.summary.md`
              : `${jsonPath}.summary.md`
            : join(project.root, ".checkcode", "reports", "summary.md");
        const generatedAt = new Date().toISOString();

        writeAtomic(jsonPath, serializeReport(evaluation.report));
        writeAtomic(
          summaryPath,
          renderSummaryMarkdown(evaluation.report, {
            generatedAt,
            thresholds: project.config.thresholds,
            fullReportPath: toPosix(relative(dirname(summaryPath), jsonPath)),
          }),
        );
        context.io.stdout(
          `Wrote ${toPosix(relative(project.root, jsonPath))}\nWrote ${toPosix(relative(project.root, summaryPath))}\n`,
        );
      } else {
        const output =
          options.format === "json"
            ? serializeReport(evaluation.report)
            : options.format === "summary"
              ? renderSummaryMarkdown(evaluation.report, {
                  thresholds: project.config.thresholds,
                })
              : renderMarkdown(evaluation.report, {
                  thresholds: project.config.thresholds,
                });

        if (options.out !== undefined) {
          writeAtomic(options.out, output);
        } else {
          context.io.stdout(output);
        }
      }

      if (!outcome.complete) {
        context.io.stderr(
          `Analysis incomplete: ${outcome.report.coverage.failedFiles} file(s) failed. See the report issues.\n`,
        );
        context.exitCode = 2;
      } else if (evaluation.gateViolations > 0) {
        context.io.stderr(
          `Gate failed: ${evaluation.gateViolations} finding(s).\n`,
        );
        context.exitCode = 1;
      }
    });
}
