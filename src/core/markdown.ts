import {
  computeHealth,
  type HealthHistoryEntry,
  type HealthThresholds,
} from "./health.js";
import type { FunctionRecord } from "../analyzers/types.js";
import type { FunctionRecordFile, Report } from "./report.js";

const DEFAULT_THRESHOLDS: HealthThresholds = {
  fileLoc: 800,
  complexity: 25,
};

export interface MarkdownOptions {
  baselineName?: string;
  generatedAt?: string;
  thresholds?: HealthThresholds;
  history?: readonly HealthHistoryEntry[];
  fullReportPath?: string;
  previousFiles?: readonly FunctionRecordFile[];
}

function table(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const lines = [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
  ];
  for (const row of rows) lines.push(`| ${row.join(" | ")} |`);
  return lines.join("\n");
}

function code(value: string): string {
  return "`" + value + "`";
}

function bar(value: number, max: number, width = 16): string {
  if (max <= 0) return "░".repeat(width);
  const filled = Math.min(width, Math.max(0, Math.round((value / max) * width)));
  return "█".repeat(filled) + "░".repeat(width - filled);
}

function delta(current: number | null, previous: number | null | undefined): string {
  if (current === null || previous === undefined || previous === null) return "-";
  const change = current - previous;
  if (change === 0) return "0";
  return change > 0 ? `+${change}` : String(change);
}

function statusForValue(value: number | null, threshold: number): string {
  if (value === null) return "🟢 ok";
  const ratio = value / threshold;
  if (ratio >= 1) return "🔴 hotspot";
  if (ratio >= 0.8) return "🟡 watch";
  return "🟢 ok";
}

function statusForCount(count: number, redAt = 3): string {
  if (count === 0) return "🟢 ok";
  if (count >= redAt) return "🔴 hotspot";
  return "🟡 watch";
}

function statusForCycles(count: number): string {
  return count === 0 ? "🟢 ok" : "🔴 hotspot";
}

function maxFunctionComplexity(file: Report["files"][number]): number | null {
  let maximum: number | null = null;
  for (const fn of file.functions) {
    if (fn.cyclomaticComplexity === null) continue;
    maximum =
      maximum === null
        ? fn.cyclomaticComplexity
        : Math.max(maximum, fn.cyclomaticComplexity);
  }
  return maximum;
}

function topFiles(report: Report, limit = 10): Report["files"] {
  return [...report.files]
    .sort(
      (left, right) =>
        right.physicalLoc - left.physicalLoc || left.path.localeCompare(right.path),
    )
    .slice(0, limit);
}

interface FunctionRow {
  path: string;
  identifier: string;
  startLine: number;
  qualifiedName: string;
  complexity: number;
  loc: number;
}

function functionRows(report: Report): FunctionRow[] {
  return report.files.flatMap((file) =>
    file.functions
      .filter(
        (fn): fn is typeof fn & { cyclomaticComplexity: number } =>
          fn.cyclomaticComplexity !== null,
      )
      .map((fn) => ({
        path: file.path,
        identifier: fn.identifier,
        startLine: fn.startLine,
        qualifiedName: fn.qualifiedName,
        complexity: fn.cyclomaticComplexity,
        loc: fn.physicalLoc,
      })),
  );
}

function metadata(report: Report, options: MarkdownOptions): string {
  const parts = [
    `**Baseline**: ${options.baselineName ? `\`${options.baselineName}\`` : "current workspace"}`,
  ];
  if (options.generatedAt !== undefined) {
    parts.push(`**Generated**: \`${options.generatedAt}\``);
  }
  parts.push(
    `**Root**: \`${report.project.root}\``,
    `**Source**: ${report.project.source}`,
    `**Schema**: ${report.schemaVersion}`,
  );
  return `> ${parts.join(" · ")}`;
}

function historySection(
  history: readonly HealthHistoryEntry[],
  thresholds: HealthThresholds,
): string {
  const ordered = [...history].sort(
    (left, right) =>
      left.createdAt.localeCompare(right.createdAt) ||
      left.name.localeCompare(right.name),
  );
  const lines: string[] = ["## Historical baselines", ""];
  lines.push(
    table(
      [
        "Baseline",
        "Date",
        "Files",
        "LOC",
        "Max file LOC",
        `Files > ${thresholds.fileLoc}`,
        "Max CC",
        `CC >= ${thresholds.complexity}`,
        "Cycles",
      ],
      [...ordered].reverse().map((entry) => [
        `\`${entry.name}\``,
        entry.createdAt.slice(0, 10),
        String(entry.files),
        String(entry.totalPhysicalLoc),
        String(entry.maxFileLoc),
        String(entry.oversizedFiles),
        entry.maxComplexity === null ? "-" : String(entry.maxComplexity),
        String(entry.highComplexityFunctions),
        String(entry.cycles),
      ]),
    ),
  );
  if (ordered.length >= 2) {
    const maxCc = Math.max(...ordered.map((entry) => entry.maxComplexity ?? 0), 1);
    const maxFile = Math.max(...ordered.map((entry) => entry.maxFileLoc), 1);
    const yMax = Math.ceil(Math.max(maxCc, maxFile / 10, 1) * 1.1);
    lines.push(
      "",
      "## Trend",
      "",
      "```mermaid",
      "xychart-beta",
      `    title "Max function CC and max file LOC / 10"`,
      `    x-axis [${ordered.map((entry) => `"${entry.name}"`).join(", ")}]`,
      `    y-axis "Value" 0 --> ${yMax}`,
      `    bar [${ordered.map((entry) => entry.maxComplexity ?? 0).join(", ")}]`,
      `    line [${ordered.map((entry) => Math.ceil(entry.maxFileLoc / 10)).join(", ")}]`,
      "```",
      "",
      "- 🟦 Bars: max function cyclomatic complexity (lower is better)",
      "- 🟥 Line: max file LOC ÷ 10 (lower is better)",
    );
  }
  return lines.join("\n");
}
function biggestChangesSection(
  report: Report,
  rows: readonly FunctionRow[],
  previousFiles: Map<string, FunctionRecordFile>,
  previousFunctions: Map<string, FunctionRecord>,
): string {
  const currentFiles = new Map(report.files.map((file) => [file.path, file]));
  const currentFunctions = new Map(
    rows.map((row) => [row.path + ":" + row.identifier, row]),
  );
  const fileChanges = report.files
    .flatMap((file) => {
      const before = previousFiles.get(file.path);
      if (before === undefined) return [];
      const change = file.physicalLoc - before.physicalLoc;
      if (change === 0) return [];
      return [{ path: file.path, before: before.physicalLoc, after: file.physicalLoc, change }];
    })
    .sort((left, right) => Math.abs(right.change) - Math.abs(left.change))
    .slice(0, 5);
  const functionChanges = rows
    .flatMap((row) => {
      const before = previousFunctions.get(row.path + ":" + row.identifier);
      if (before === undefined || before.cyclomaticComplexity === null) return [];
      const change = row.complexity - before.cyclomaticComplexity;
      if (change === 0) return [];
      return [
        {
          label: row.qualifiedName,
          location: row.path + ":" + row.startLine,
          before: before.cyclomaticComplexity,
          after: row.complexity,
          change,
        },
      ];
    })
    .sort((left, right) => Math.abs(right.change) - Math.abs(left.change))
    .slice(0, 5);
  const addedFiles = report.files.filter((file) => !previousFiles.has(file.path)).length;
  const removedFiles = [...previousFiles.keys()].filter((path) => !currentFiles.has(path)).length;
  const addedFunctions = rows.filter(
    (row) => !previousFunctions.has(row.path + ":" + row.identifier),
  ).length;
  const removedFunctions = [...previousFunctions.keys()].filter(
    (key) => !currentFunctions.has(key),
  ).length;
  const lines = [
    "## Biggest changes vs previous",
    "",
    `Files: +${addedFiles} added, -${removedFiles} removed. Functions: +${addedFunctions} added, -${removedFunctions} removed.`,
  ];
  if (fileChanges.length > 0) {
    lines.push(
      "",
      "### File LOC",
      "",
      table(
        ["File", "Before", "After", "Δ"],
        fileChanges.map((change) => [
          code(change.path),
          String(change.before),
          String(change.after),
          delta(change.after, change.before),
        ]),
      ),
    );
  }
  if (functionChanges.length > 0) {
    lines.push(
      "",
      "### Function complexity",
      "",
      table(
        ["Function", "Location", "Before", "After", "Δ"],
        functionChanges.map((change) => [
          code(change.label),
          code(change.location),
          String(change.before),
          String(change.after),
          delta(change.after, change.before),
        ]),
      ),
    );
  }
  if (fileChanges.length === 0 && functionChanges.length === 0) {
    lines.push("", "_No common file/function metric changes._");
  }
  return lines.join("\n");
}
export function renderMarkdown(
  report: Report,
  options: MarkdownOptions = {},
): string {
  const thresholds = options.thresholds ?? DEFAULT_THRESHOLDS;
  const health = computeHealth(report.files, report.cycles, thresholds);
  const previous =
    options.history !== undefined && options.history.length >= 2
      ? options.history[options.history.length - 2]
      : null;
  const rows = functionRows(report);
  const maxFileLoc = Math.max(health.maxFileLoc, 1);
  const maxComplexity = Math.max(health.maxComplexity ?? 0, 1);
  const averageLoc =
    health.files === 0 ? 0 : Math.round(health.totalPhysicalLoc / health.files);

  const lines: string[] = [
    "# CheckCode report",
    "",
    metadata(report, options),
    "",
    `- Analyzers: ${report.analyzers.map((analyzer) => `${analyzer.id}@${analyzer.version}`).join(", ") || "none"}`,
    "",
    "## Scorecard",
    "",
    table(
      ["Metric", "Current", "Change", "Threshold", "Status"],
      [
        [
          "Circular dependencies",
          String(health.cycles),
          delta(health.cycles, previous?.cycles),
          "0 (hard)",
          statusForCycles(health.cycles),
        ],
        [
          "Max function complexity",
          health.maxComplexity === null ? "-" : String(health.maxComplexity),
          delta(health.maxComplexity, previous?.maxComplexity),
          String(thresholds.complexity),
          statusForValue(health.maxComplexity, thresholds.complexity),
        ],
        [
          `Functions CC >= ${thresholds.complexity}`,
          String(health.highComplexityFunctions),
          delta(health.highComplexityFunctions, previous?.highComplexityFunctions),
          "-",
          statusForCount(health.highComplexityFunctions),
        ],
        [
          "Max file LOC",
          String(health.maxFileLoc),
          delta(health.maxFileLoc, previous?.maxFileLoc),
          String(thresholds.fileLoc),
          statusForValue(health.maxFileLoc, thresholds.fileLoc),
        ],
        [
          `Files > ${thresholds.fileLoc} LOC`,
          String(health.oversizedFiles),
          delta(health.oversizedFiles, previous?.oversizedFiles),
          "-",
          statusForCount(health.oversizedFiles),
        ],
        [
          "Files / total LOC",
          `${health.files} / ${health.totalPhysicalLoc}`,
          delta(health.totalPhysicalLoc, previous?.totalPhysicalLoc),
          `average ${averageLoc} LOC`,
          "ℹ️ info",
        ],
      ],
    ),
  ];

  if (options.history !== undefined && options.history.length > 0) {
    lines.push("", historySection(options.history, thresholds));
  }

  lines.push("", "## Top files by size", "");
  const files = topFiles(report);
  if (files.length === 0) {
    lines.push("_No analyzed files._");
  } else {
    lines.push(
      table(
        ["#", "File", "LOC", "Max CC", "Heat", "Status"],
        files.map((file, index) => [
          String(index + 1),
          `\`${file.path}\``,
          String(file.physicalLoc),
          maxFunctionComplexity(file) === null
            ? "-"
            : String(maxFunctionComplexity(file)),
          `\`${bar(file.physicalLoc, maxFileLoc)}\``,
          statusForValue(file.physicalLoc, thresholds.fileLoc),
        ]),
      ),
    );
  }

  lines.push("", "## Top complexity functions", "");
  const complex = [...rows]
    .sort(
      (left, right) =>
        right.complexity - left.complexity ||
        right.loc - left.loc ||
        left.qualifiedName.localeCompare(right.qualifiedName),
    )
    .slice(0, 15);
  if (complex.length === 0) {
    lines.push("_No measured functions._");
  } else {
    lines.push(
      table(
        ["Function", "Location", "CC", "LOC", "Heat", "Status"],
        complex.map((row) => [
          `\`${row.qualifiedName}\``,
          `\`${row.path}:${row.startLine}\``,
          String(row.complexity),
          String(row.loc),
          `\`${bar(row.complexity, maxComplexity)}\``,
          statusForValue(row.complexity, thresholds.complexity),
        ]),
      ),
    );
  }

  lines.push("", "## Coverage", "");
  lines.push(
    table(
      [
        "Selected",
        "Analyzed",
        "Unsupported",
        "Failed",
        "Excluded",
        "Test",
        "Generated",
        "Vendor",
        "Complete",
      ],
      [[
        String(report.coverage.selectedFiles),
        String(report.coverage.analyzedFiles),
        String(report.coverage.unsupportedFiles),
        String(report.coverage.failedFiles),
        String(report.coverage.excludedFiles),
        String(report.coverage.testFiles),
        String(report.coverage.generatedFiles),
        String(report.coverage.vendorFiles),
        report.coverage.complete ? "yes" : "no",
      ]],
    ),
  );

  lines.push("", "## Dependency cycles", "");
  if (report.cycles.length === 0) {
    lines.push("_No cyclic components detected._");
  } else {
    for (const cycle of report.cycles) {
      lines.push(
        `- ${cycle.members.map((member) => `\`${member}\``).join(" -> ")}`,
      );
    }
  }

  lines.push("", "## Findings", "");
  if (report.findings.length === 0) {
    lines.push("_No findings._");
  } else {
    lines.push(
      table(
        ["Severity", "Metric", "Path", "Function", "Value", "Threshold"],
        report.findings.map((finding) => [
          finding.severity === "gate" ? "🔴 gate" : "🟡 advisory",
          finding.metric,
          `\`${finding.path}\``,
          finding.function === null ? "-" : `\`${finding.function}\``,
          finding.value === null ? "-" : String(finding.value),
          finding.threshold === null ? "-" : String(finding.threshold),
        ]),
      ),
    );
  }

  lines.push("", "## Exceptions", "");
  if (report.exceptions.length === 0) {
    lines.push("_No policy exceptions._");
  } else {
    lines.push(
      table(
        ["Status", "Target", "Metric", "Rationale", "Owner", "Expires", "Findings"],
        report.exceptions.map((exception) => [
          exception.status,
          `\`${exception.target}\``,
          exception.metric,
          exception.rationale.replace(/\|/g, "\\|"),
          exception.owner ?? "-",
          exception.expires ?? "-",
          String(exception.findingIds.length),
        ]),
      ),
    );
  }

  lines.push("", "## Issues", "");
  if (report.issues.length === 0) {
    lines.push("_No issues._");
  } else {
    lines.push(
      table(
        ["Code", "Path", "Message"],
        report.issues.map((issue) => [
          issue.code,
          `\`${issue.path}\``,
          issue.message.replace(/\|/g, "\\|").replace(/\n/g, " "),
        ]),
      ),
    );
  }

  if (report.skipped.unsupported.length > 0) {
    lines.push("", "## Unsupported languages", "");
    lines.push(
      table(
        ["Path", "Language"],
        report.skipped.unsupported.map((file) => [
          `\`${file.path}\``,
          file.language ?? "unknown",
        ]),
      ),
    );
  }

  lines.push(
    "",
    "> Metrics are diagnostic signals, not proof of correctness or quality. Thresholds are advisory unless a gate is enabled.",
    "",
  );

  return lines.join("\n");
}


export function renderSummaryMarkdown(
  report: Report,
  options: MarkdownOptions = {},
): string {
  const thresholds = options.thresholds ?? DEFAULT_THRESHOLDS;
  const health = computeHealth(report.files, report.cycles, thresholds);
  const previous =
    options.history !== undefined && options.history.length >= 2
      ? options.history[options.history.length - 2]
      : null;
  const rows = functionRows(report);
  const maxFileLoc = Math.max(health.maxFileLoc, 1);
  const maxComplexity = Math.max(health.maxComplexity ?? 0, 1);
  const files = topFiles(report, 5);
  const previousFileMap =
    options.previousFiles === undefined
      ? null
      : new Map(options.previousFiles.map((file) => [file.path, file]));
  const previousFunctionMap: Map<string, FunctionRecord> | null =
    options.previousFiles === undefined
      ? null
      : new Map(
          options.previousFiles.flatMap((file) =>
            file.functions.map(
              (fn): [string, FunctionRecord] => [
                `${file.path}:${fn.identifier}`,
                fn,
              ],
            ),
          ),
        );
  const complex = [...rows]
    .sort(
      (left, right) =>
        right.complexity - left.complexity ||
        right.loc - left.loc ||
        left.qualifiedName.localeCompare(right.qualifiedName),
    )
    .slice(0, 5);
  const advisory = report.findings.filter(
    (finding) => finding.severity === "advisory",
  ).length;
  const gate = report.findings.length - advisory;

  const lines: string[] = [
    "# CheckCode summary",
    "",
    metadata(report, options),
    "",
    `- Analyzers: ${report.analyzers.map((analyzer) => `${analyzer.id}@${analyzer.version}`).join(", ") || "none"}`,
    "",
    "## Scorecard",
    "",
    table(
      ["Metric", "Current", "Change", "Threshold", "Status"],
      [
        [
          "Circular dependencies",
          String(health.cycles),
          delta(health.cycles, previous?.cycles),
          "0 (hard)",
          statusForCycles(health.cycles),
        ],
        [
          "Max function complexity",
          health.maxComplexity === null ? "-" : String(health.maxComplexity),
          delta(health.maxComplexity, previous?.maxComplexity),
          String(thresholds.complexity),
          statusForValue(health.maxComplexity, thresholds.complexity),
        ],
        [
          `Functions CC >= ${thresholds.complexity}`,
          String(health.highComplexityFunctions),
          delta(health.highComplexityFunctions, previous?.highComplexityFunctions),
          "-",
          statusForCount(health.highComplexityFunctions),
        ],
        [
          "Max file LOC",
          String(health.maxFileLoc),
          delta(health.maxFileLoc, previous?.maxFileLoc),
          String(thresholds.fileLoc),
          statusForValue(health.maxFileLoc, thresholds.fileLoc),
        ],
        [
          `Files > ${thresholds.fileLoc} LOC`,
          String(health.oversizedFiles),
          delta(health.oversizedFiles, previous?.oversizedFiles),
          "-",
          statusForCount(health.oversizedFiles),
        ],
        [
          "Files / total LOC",
          `${health.files} / ${health.totalPhysicalLoc}`,
          delta(health.totalPhysicalLoc, previous?.totalPhysicalLoc),
          "-",
          "ℹ️ info",
        ],
      ],
    ),
    "",
    ...(options.history !== undefined && options.history.length > 0
      ? [historySection(options.history, thresholds), ""]
      : []),
    ...(previousFileMap === null || previousFunctionMap === null
      ? []
      : [biggestChangesSection(report, rows, previousFileMap, previousFunctionMap), ""]),
    "## Top files",
    "",
  ];

  if (files.length === 0) {
    lines.push("_No analyzed files._");
  } else {
    lines.push(
      table(
        ["#", "File", "LOC", "Max CC", "Heat", "Status"],
        files.map((file, index) => [
          String(index + 1),
          code(file.path),
          String(file.physicalLoc),
          maxFunctionComplexity(file) === null
            ? "-"
            : String(maxFunctionComplexity(file)),
          code(bar(file.physicalLoc, maxFileLoc)),
          statusForValue(file.physicalLoc, thresholds.fileLoc),
        ]),
      ),
    );
  }

  lines.push("", "## Top functions", "");
  if (complex.length === 0) {
    lines.push("_No measured functions._");
  } else {
    lines.push(
      table(
        ["Function", "Location", "CC", "LOC", "Heat", "Status"],
        complex.map((row) => [
          code(row.qualifiedName),
          code(row.path + ":" + row.startLine),
          String(row.complexity),
          String(row.loc),
          code(bar(row.complexity, maxComplexity)),
          statusForValue(row.complexity, thresholds.complexity),
        ]),
      ),
    );
  }

  lines.push(
    "",
    "## Findings",
    "",
    `Findings: ${advisory} advisory, ${gate} gate.`,
  );
  if (report.findings.length > 0) {
    lines.push(
      "",
      table(
        ["Severity", "Metric", "Path", "Value", "Threshold"],
        report.findings.slice(0, 5).map((finding) => [
          finding.severity === "gate" ? "🔴 gate" : "🟡 advisory",
          finding.metric,
          `\`${finding.path}\``,
          finding.value === null ? "-" : String(finding.value),
          finding.threshold === null ? "-" : String(finding.threshold),
        ]),
      ),
    );
    if (report.findings.length > 5) {
      lines.push("", `... and ${report.findings.length - 5} more.`);
    }
  }

  lines.push(
    "",
    "## Coverage",
    "",
    table(
      ["Selected", "Analyzed", "Unsupported", "Failed", "Complete"],
      [[
        String(report.coverage.selectedFiles),
        String(report.coverage.analyzedFiles),
        String(report.coverage.unsupportedFiles),
        String(report.coverage.failedFiles),
        report.coverage.complete ? "yes" : "no",
      ]],
    ),
  );

  if (report.issues.length > 0) {
    lines.push("", "## Issues", "");
    for (const issue of report.issues.slice(0, 3)) {
      lines.push(`- ${issue.code}: \`${issue.path}\` - ${issue.message}`);
    }
    if (report.issues.length > 3) {
      lines.push(`- ... and ${report.issues.length - 3} more.`);
    }
  }

  lines.push(
    "",
    options.fullReportPath !== undefined
      ? `> Full report: \`${options.fullReportPath}\``
      : "> Full report: run `checkcode scan --format json`.",
    "",
    "> Metrics are diagnostic signals, not proof of correctness or quality.",
    "",
  );

  return lines.join("\n");
}
