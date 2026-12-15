import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);

/** Copies the framework-free @tigawanna/credit bundle into _site/assets/credit. */
export function copyCreditBundle({ outDir }) {
  const packageFile = require.resolve("@tigawanna/credit/package.json");
  const distDir = join(dirname(packageFile), "dist");
  const targetDir = join(outDir, "assets", "credit");
  mkdirSync(targetDir, { recursive: true });
  for (const file of readdirSync(distDir)) {
    if (file.endsWith(".mjs") || file === "styles.css") {
      copyFileSync(join(distDir, file), join(targetDir, file));
    }
  }
}
