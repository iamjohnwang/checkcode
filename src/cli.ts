#!/usr/bin/env node
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Command, CommanderError } from "commander";
import { registerBaselineCommand } from "./commands/baseline.js";
import { registerDiffCommand } from "./commands/diff.js";
import { registerInitCommand } from "./commands/init.js";
import { registerScanCommand } from "./commands/scan.js";
import type { CliContext, CliIO } from "./commands/context.js";
import { VERSION } from "./version.js";

export type { CliContext, CliIO } from "./commands/context.js";

interface BuildInfo {
  version?: string;
  commit?: string | null;
  commitDate?: string | null;
  builtAt?: string | null;
  dirty?: boolean;
}

function loadBuildInfo(): BuildInfo {
  try {
    return JSON.parse(
      readFileSync(new URL("./build-info.json", import.meta.url), "utf8"),
    ) as BuildInfo;
  } catch {
    return { version: VERSION, commit: null, builtAt: null, dirty: false };
  }
}

function buildLabel(info: BuildInfo): string {
  if (info.commit === undefined || info.commit === null) {
    return "build local source";
  }
  const dirty = info.dirty === true ? "+dirty" : "";
  const builtAt = info.builtAt ? ` · ${info.builtAt}` : "";
  return `build ${info.commit}${dirty}${builtAt}`;
}

const buildInfo = loadBuildInfo();
const version = buildInfo.version ?? VERSION;

const defaultIO: CliIO = {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
};

export function createProgram(
  context: CliContext = { io: defaultIO, exitCode: 0 },
): Command {
  const program = new Command();
  program
    .name("checkcode")
    .description("Deterministic structural metrics for code written with AI.")
    .version(version)
    .exitOverride();
  program.addHelpText(
    "before",
    `CheckCode v${version} · ${buildLabel(buildInfo)}`,
  );
  program.configureOutput({
    writeOut: (text) => context.io.stdout(text),
    writeErr: (text) => context.io.stderr(text),
  });
  registerInitCommand(program, context);
  registerScanCommand(program, context);
  registerBaselineCommand(program, context);
  registerDiffCommand(program, context);
  return program;
}

export async function runCli(
  argv: readonly string[],
  io: CliIO = defaultIO,
): Promise<number> {
  const context: CliContext = { io, exitCode: 0 };
  const program = createProgram(context);

  try {
    await program.parseAsync([...argv]);
    return context.exitCode;
  } catch (error) {
    if (error instanceof CommanderError) {
      if (error.exitCode === 0) return context.exitCode;
      return 2;
    }
    io.stderr(`${error instanceof Error ? error.message : String(error)}\n`);
    return 2;
  }
}

function isMainModule(): boolean {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  try {
    const entryPath = realpathSync(entry);
    const modulePath = realpathSync(fileURLToPath(import.meta.url));
    return process.platform === "win32"
      ? entryPath.toLowerCase() === modulePath.toLowerCase()
      : entryPath === modulePath;
  } catch {
    return false;
  }
}

if (isMainModule()) {
  runCli(process.argv)
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
      process.exitCode = 2;
    });
}
