import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { build } from "vite";

const require = createRequire(import.meta.url);

/**
 * Bundles @tigawanna/credit's framework-free custom element (and its StyleX
 * runtime) into a single browser-ready file, plus the published stylesheet.
 */
export async function copyCreditBundle({ outDir }) {
  const packageFile = require.resolve("@tigawanna/credit/package.json");
  const packageDir = dirname(packageFile);
  const targetDir = join(outDir, "assets", "credit");
  mkdirSync(targetDir, { recursive: true });

  await build({
    configFile: false,
    logLevel: "warn",
    root: packageDir,
    build: {
      emptyOutDir: false,
      outDir: targetDir,
      lib: {
        entry: join(packageDir, "dist", "element.mjs"),
        formats: ["es"],
        fileName: () => "element.js",
      },
    },
  });

  copyFileSync(join(packageDir, "dist", "styles.css"), join(targetDir, "styles.css"));
}
