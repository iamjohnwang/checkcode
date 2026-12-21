import { existsSync, mkdirSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

export function writeAtomic(path: string, content: string): void {
  const absolutePath = resolve(path);
  mkdirSync(dirname(absolutePath), { recursive: true });
  const temporary = `${absolutePath}.${process.pid}.tmp`;
  writeFileSync(temporary, content);
  try {
    renameSync(temporary, absolutePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if ((code === "EEXIST" || code === "EPERM") && existsSync(absolutePath)) {
      unlinkSync(absolutePath);
      renameSync(temporary, absolutePath);
      return;
    }
    try {
      unlinkSync(temporary);
    } catch {
      // Ignore cleanup failures.
    }
    throw error;
  }
}
