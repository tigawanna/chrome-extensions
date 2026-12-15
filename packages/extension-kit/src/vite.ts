import path from "node:path";
import babel from "@rolldown/plugin-babel";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import analyze from "rollup-plugin-analyzer";
import { defineConfig, type UserConfig } from "vite";
import webExtension, { readJsonFile } from "vite-plugin-web-extension";
import { viteZip } from "vite-plugin-zip-file";

interface AnalyzeFilterOptions {
  size: number;
}

interface ExtensionConfigOptions {
  /** App directory; defaults to the directory vite runs in. */
  root?: string;
  /** Extra html entries beyond the manifest, e.g. a DevTools panel page. */
  additionalInputs?: string[];
  /** Emit dist.zip next to dist/ for the Chrome Web Store upload. */
  zip?: boolean;
  /** Print a bundle-size report after the build. */
  analyze?: boolean;
  analyzeFilter?: (module: AnalyzeFilterOptions) => boolean;
}

/**
 * Manifest entries come from src/manifest.json; name, description and version
 * are taken from package.json so the manifest never drifts from the release.
 */
export function generateManifest(root = process.cwd()) {
  const manifest = readJsonFile(path.join(root, "src/manifest.json"));
  const pkg = readJsonFile(path.join(root, "package.json"));
  return {
    name: pkg.name,
    description: pkg.description,
    version: pkg.version,
    ...manifest,
  };
}

/** Shared Vite setup for every Chrome extension in apps/. */
export function createExtensionConfig({
  root = process.cwd(),
  additionalInputs,
  zip = true,
  analyze: analyzeBundle = false,
  analyzeFilter = (module) => module.size > 40000,
}: ExtensionConfigOptions = {}): UserConfig {
  return defineConfig({
    plugins: [
      babel({
        plugins: [["babel-plugin-react-compiler", {}]],
      }),
      react(),
      tailwindcss(),
      webExtension({
        manifest: () => generateManifest(root),
        ...(additionalInputs && { additionalInputs }),
      }),
      ...(zip
        ? [
            viteZip({
              folderPath: path.resolve(root, "dist"),
              outPath: path.resolve(root),
              zipName: "dist.zip",
              enabled: true,
            }),
          ]
        : []),
      ...(analyzeBundle ? [analyze({ filter: analyzeFilter })] : []),
    ],
    resolve: {
      alias: {
        "@": path.resolve(root, "src"),
      },
    },
  });
}
