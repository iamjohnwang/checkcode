import type { Command } from "commander";
import { initProject } from "../project/init.js";
import { resolveProjectRoot } from "../project/root.js";
import type { CliContext } from "./context.js";

interface InitOptions {
  root?: string;
}

export function registerInitCommand(program: Command, context: CliContext): void {
  program
    .command("init")
    .description("Create the CheckCode project policy scaffold")
    .option("--root <path>", "start directory for project root resolution")
    .action((options: InitOptions) => {
      const resolved = resolveProjectRoot(options.root ?? process.cwd());
      const result = initProject(resolved.root);
      for (const path of result.created) {
        context.io.stdout(`Created ${path}\n`);
      }
      for (const path of result.skipped) {
        context.io.stdout(`Skipped ${path} (exists)\n`);
      }
    });
}
