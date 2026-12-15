// Bundles the injected picker as a self-contained IIFE into dist/picker.js.
// It runs after the main build (which empties dist/) and before `vite` in dev.
import path from "node:path";
import { build } from "vite";

const root = path.resolve(import.meta.dirname, "..");

await build({
  configFile: false,
  root,
  logLevel: "warn",
  build: {
    outDir: path.join(root, "dist"),
    emptyOutDir: false,
    minify: true,
    lib: {
      entry: path.join(root, "src/picker-entry.ts"),
      formats: ["iife"],
      name: "SelectorXRayPicker",
      fileName: () => "picker.js",
    },
  },
});
