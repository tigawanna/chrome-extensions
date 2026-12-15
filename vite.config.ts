import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: {
    ignorePatterns: [
      "**/dist/**",
      "**/dist.zip",
      "**/public/**",
      "**/components.json",
      "**/*.html",
    ],
  },
  staged: {
    "*": (files: readonly string[]) => {
      const checked = files.filter((file) => !file.endsWith("dist.zip"));
      if (checked.length === 0) return [];
      return `vp check --fix ${checked.map((file) => `'${file}'`).join(" ")}`;
    },
  },
  lint: {
    ignorePatterns: ["**/dist/**", "**/public/**"],
    options: { typeAware: true, typeCheck: true },
    categories: { correctness: "error" },
    rules: {
      "no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true },
      ],
      "no-nested-ternary": "warn",
    },
  },
});
