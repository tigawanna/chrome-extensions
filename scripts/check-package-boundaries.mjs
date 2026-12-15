// Shared packages build for every extension in apps/, so none of them may import
// app code (the `@/` alias or a relative path into apps/). Run by `pnpm lint`.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const PACKAGES = join(ROOT, "packages");
const FORBIDDEN = /(?:from|import)\s*\(?\s*["'](?:@\/|.*\/apps\/)/;
const SKIP = new Set(["node_modules", "dist", ".turbo"]);

function* sourceFiles(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* sourceFiles(path);
    else if (/\.(ts|tsx|mts|js|mjs)$/.test(name)) yield path;
  }
}

const offenders = [];
for (const file of sourceFiles(PACKAGES)) {
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, index) => {
      if (FORBIDDEN.test(line))
        offenders.push(`${relative(ROOT, file)}:${index + 1}: ${line.trim()}`);
    });
}

if (offenders.length > 0) {
  console.error("Shared packages must not import app code. Move the code into a package:");
  for (const offender of offenders) console.error(`  ${offender}`);
  process.exit(1);
}
