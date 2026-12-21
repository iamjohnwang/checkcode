import type { DiffFinding, DiffMetricChange, DiffReport } from "./diff.js";

function table(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const lines = [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
  ];
  for (const row of rows) lines.push(`| ${row.join(" | ")} |`);
  return lines.join("\n");
}

function formatValue(value: number | null): string {
  return value === null ? "-" : String(value);
}

function formatRelative(value: number | null): string {
  if (value === null) return "-";
  return `${(value * 100).toFixed(1)}%`;
}

function findingTable(findings: readonly DiffFinding[]): string {
  if (findings.length === 0) return "_None._";
  return table(
    ["Metric", "Path", "Function", "Before", "After", "Threshold"],
    findings.map((finding) => [
      finding.metric,
      `\`${finding.path}\``,
      finding.function === null ? "-" : `\`${finding.function}\``,
      formatValue(finding.beforeValue),
      formatValue(finding.afterValue),
      formatValue(finding.threshold),
    ]),
  );
}

function metricTable(changes: readonly DiffMetricChange[]): string {
  if (changes.length === 0) return "_No metric changes._";
  return table(
    ["Direction", "Metric", "Path", "Function", "Before", "After", "Delta", "Relative"],
    changes.map((change) => [
      change.direction,
      change.metric,
      `\`${change.path}\``,
      change.function === null ? "-" : `\`${change.function}\``,
      formatValue(change.before),
      formatValue(change.after),
      formatValue(change.absoluteDelta),
      formatRelative(change.relativeDelta),
    ]),
  );
}

function list(items: readonly string[]): string {
  if (items.length === 0) return "_None._";
  return items.map((item) => `- \`${item}\``).join("\n");
}

function cycleList(cycles: readonly string[][]): string {
  if (cycles.length === 0) return "_None._";
  return cycles
    .map((cycle) => `- ${cycle.map((member) => `\`${member}\``).join(" -> ")}`)
    .join("\n");
}

export function renderDiffMarkdown(diff: DiffReport): string {
  const lines: string[] = [
    "# CheckCode diff",
    "",
    `- Baseline: \`${diff.baseline.name}\``,
    `- Baseline created: ${diff.baseline.createdAt}`,
    `- Baseline commit: ${diff.baseline.commit ?? "unknown"}`,
    `- Current commit: ${diff.current?.commit ?? "unknown"}${diff.current?.dirty ? " (dirty)" : ""}`,
    "",
    "## Summary",
    "",
    table(
      [
        "Files added",
        "Files removed",
        "Functions added",
        "Functions removed",
        "New findings",
        "Resolved",
        "Worsening",
        "Improving",
        "Cycles added",
        "Cycles removed",
        "Coverage changed",
      ],
      [[
        String(diff.summary.filesAdded),
        String(diff.summary.filesRemoved),
        String(diff.summary.functionsAdded),
        String(diff.summary.functionsRemoved),
        String(diff.summary.findingsNew),
        String(diff.summary.findingsResolved),
        String(diff.summary.findingsWorsening),
        String(diff.summary.findingsImproving),
        String(diff.summary.cyclesAdded),
        String(diff.summary.cyclesRemoved),
        diff.summary.coverageChanged ? "yes" : "no",
      ]],
    ),
    "",
    "## Files",
    "",
    "### Added",
    "",
    list(diff.files.added),
    "",
    "### Removed",
    "",
    list(diff.files.removed),
    "",
    "## Findings",
    "",
    "### New",
    "",
    findingTable(diff.findings.new),
    "",
    "### Resolved",
    "",
    findingTable(diff.findings.resolved),
    "",
    "### Worsening",
    "",
    findingTable(diff.findings.worsening),
    "",
    "### Improving",
    "",
    findingTable(diff.findings.improving),
    "",
    "## Metric changes",
    "",
    metricTable(diff.metrics),
    "",
    "## Cycles",
    "",
    "### Added",
    "",
    cycleList(diff.cycles.added),
    "",
    "### Removed",
    "",
    cycleList(diff.cycles.removed),
    "",
    "## Coverage",
    "",
    table(
      ["Metric", "Before", "After"],
      [
        ["Selected files", String(diff.coverage.before.selectedFiles), String(diff.coverage.after.selectedFiles)],
        ["Analyzed files", String(diff.coverage.before.analyzedFiles), String(diff.coverage.after.analyzedFiles)],
        ["Unsupported", String(diff.coverage.before.unsupportedFiles), String(diff.coverage.after.unsupportedFiles)],
        ["Failed", String(diff.coverage.before.failedFiles), String(diff.coverage.after.failedFiles)],
        ["Excluded", String(diff.coverage.before.excludedFiles), String(diff.coverage.after.excludedFiles)],
        ["Complete", diff.coverage.before.complete ? "yes" : "no", diff.coverage.after.complete ? "yes" : "no"],
      ],
    ),
    "",
    "> Renamed files may appear as an addition and a removal. Metrics are diagnostic signals, not proof of quality.",
    "",
  ];
  return lines.join("\n");
}
