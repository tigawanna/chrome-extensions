import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: [
      "src/index.ts",
      "src/dev.ts",
      "src/embed.ts",
      "src/picker.ts",
      "src/selector.ts",
      "src/output.ts",
      "src/storage.ts",
    ],
    format: ["esm"],
    platform: "browser",
    dts: true,
    clean: true,
    outDir: "dist",
    sourcemap: true,
    tsconfig: "./tsconfig.json",
    exports: { devExports: true },
  },
});
