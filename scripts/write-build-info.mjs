import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
let commit = null;
let commitDate = null;
let dirty = false;

try {
  commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], {
    encoding: "utf8",
  }).trim();
  commitDate = execFileSync("git", ["show", "-s", "--format=%cI", "HEAD"], {
    encoding: "utf8",
  }).trim();
  dirty =
    execFileSync("git", ["status", "--porcelain"], { encoding: "utf8" }).trim()
      .length > 0;
} catch {
  // Source archives or installed packages may not have Git metadata.
}

mkdirSync("dist", { recursive: true });
writeFileSync(
  "dist/build-info.json",
  JSON.stringify(
    {
      version: pkg.version,
      commit,
      commitDate,
      builtAt: new Date().toISOString(),
      dirty,
    },
    null,
    2,
  ) + "\n",
);
