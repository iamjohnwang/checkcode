import type { AnalyzerRegistry } from "../analyzers/registry.js";
import type { ProjectConfig } from "../config/config.js";
import { computeHealth, type HealthHistoryEntry } from "../core/health.js";
import { renderSummaryMarkdown } from "../core/markdown.js";
import { scanProject } from "../core/scan.js";
import { evaluatePolicy } from "../policy/evaluate.js";
import type { PolicyException } from "../policy/exceptions.js";
import { BaselineError } from "./errors.js";
import { buildDiff } from "./diff.js";
import { renderDiffMarkdown } from "./diff-markdown.js";
import { createSnapshot, type Snapshot } from "./snapshot.js";
import {
  listSnapshots,
  loadSnapshot,
  readGitState,
  saveBaselineBundle,
} from "./store.js";

export interface BaselineProject {
  root: string;
  config: ProjectConfig;
  exceptions: readonly PolicyException[];
}

export interface SaveBaselineOptions {
  registry: AnalyzerRegistry;
  includeUntracked?: boolean;
  exclude?: readonly string[];
  replace?: boolean;
  now?: Date;
  warn?: (message: string) => void;
}

export interface SaveBaselineResult {
  target: string;
  previousName: string | null;
}

export function saveBaseline(
  project: BaselineProject,
  name: string,
  options: SaveBaselineOptions,
): SaveBaselineResult {
  const now = options.now ?? new Date();
  const outcome = scanProject({
    root: project.root,
    registry: options.registry,
    config: project.config,
    includeUntracked: options.includeUntracked === true,
    exclude: options.exclude,
  });
  if (!outcome.complete) {
    throw new BaselineError(
      `Analysis incomplete: ${outcome.report.coverage.failedFiles} file(s) failed; refusing to save a baseline.`,
    );
  }

  const report = evaluatePolicy(
    outcome.report,
    project.config,
    project.exceptions,
  ).report;

  const existing = listSnapshots(project.root)
    .filter((item) => item.name !== name)
    .sort(
      (left, right) =>
        left.createdAt.localeCompare(right.createdAt) ||
        left.name.localeCompare(right.name),
    );
  const previousName = existing[existing.length - 1]?.name ?? null;

  const git = readGitState(project.root);
  const snapshot = createSnapshot(
    report,
    project.config,
    git,
    now,
    previousName,
  );

  const history: HealthHistoryEntry[] = existing.map((item) => {
    const previousSnapshot = loadSnapshot(project.root, item.name);
    return {
      name: item.name,
      createdAt: item.createdAt,
      ...computeHealth(
        previousSnapshot.comparable.files,
        previousSnapshot.comparable.cycles,
        project.config.thresholds,
      ),
    };
  });
  history.push({
    name,
    createdAt: snapshot.meta.createdAt,
    ...computeHealth(report.files, report.cycles, project.config.thresholds),
  });
  history.sort(
    (left, right) =>
      left.createdAt.localeCompare(right.createdAt) ||
      left.name.localeCompare(right.name),
  );

  const order = [
    ...existing.map((item) => ({
      name: item.name,
      createdAt: item.createdAt,
    })),
    { name, createdAt: snapshot.meta.createdAt },
  ].sort(
    (left, right) =>
      left.createdAt.localeCompare(right.createdAt) ||
      left.name.localeCompare(right.name),
  );
  const historyJson =
    JSON.stringify(
      {
        schemaVersion: "1.0",
        baseline: name,
        order,
        previous: previousName,
      },
      null,
      2,
    ) + "\n";

  const diffArtifacts = (
    parentName: string,
  ): { json: string; markdown: string } => {
    const parentSnapshot: Snapshot = loadSnapshot(project.root, parentName);
    try {
      const diff = buildDiff(parentSnapshot, report, {
        baselineName: parentName,
        config: project.config,
        exceptions: project.exceptions,
        currentGit: git,
        now,
      });
      return {
        json: JSON.stringify(diff, null, 2) + "\n",
        markdown: renderDiffMarkdown(diff),
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      options.warn?.(
        `Warning: no diff generated against '${parentName}': ${message}\n`,
      );
      return {
        json:
          JSON.stringify(
            {
              schemaVersion: "1.0",
              compatible: false,
              baseline: parentName,
              message,
            },
            null,
            2,
          ) + "\n",
        markdown: `# CheckCode diff

Baseline \`${parentName}\` is incompatible:

> ${message}

No diff was generated.
`,
      };
    }
  };

  const previousFiles =
    previousName === null
      ? undefined
      : loadSnapshot(project.root, previousName).comparable.files;
  const previousDiff =
    previousName === null ? undefined : diffArtifacts(previousName);

  const target = saveBaselineBundle(
    project.root,
    name,
    {
      snapshot,
      summaryMarkdown: renderSummaryMarkdown(
        {
          ...report,
          project: { ...report.project, root: "." },
        },
        {
          baselineName: name,
          generatedAt: snapshot.meta.createdAt,
          thresholds: project.config.thresholds,
          history,
          fullReportPath: "snapshot.json",
          previousFiles,
        },
      ),
      historyJson,
      diffFromPreviousJson: previousDiff?.json,
      diffFromPreviousMarkdown: previousDiff?.markdown,
    },
    { replace: options.replace === true },
  );

  return { target, previousName };
}
