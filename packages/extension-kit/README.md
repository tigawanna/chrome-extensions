# @repo/extension-kit

Shared Vite configuration for Chrome extensions: one `createExtensionConfig()`
call gives an app React (with the React Compiler), Tailwind, manifest-driven
web-extension bundling, the `dist.zip` store upload, an optional bundle-size
report, and the `@/` alias.

```ts
// apps/<app>/vite.config.ts
import { createExtensionConfig } from "@repo/extension-kit/vite";

export default createExtensionConfig({
  additionalInputs: ["src/devtools/panel.html"],
  analyze: true,
});
```

## Options

All options are optional and passed as one named object.

| Option             | Type                  | Default         | What it does                                                        |
| ------------------ | --------------------- | --------------- | ------------------------------------------------------------------- |
| `root`             | `string`              | `process.cwd()` | App directory; anchors `src/`, `dist/` and the manifest paths       |
| `additionalInputs` | `string[]`            | -               | Extra HTML entries beyond the manifest (e.g. a DevTools panel page) |
| `zip`              | `boolean`             | `true`          | Emit `dist.zip` next to `dist/` for the Chrome Web Store upload     |
| `analyze`          | `boolean`             | `false`         | Print a bundle-size report after the build                          |
| `analyzeFilter`    | `(module) => boolean` | `size > 40000`  | Which modules the report highlights                                 |

The config wires, in order: `@rolldown/plugin-babel` with
`babel-plugin-react-compiler`, `@vitejs/plugin-react`, `@tailwindcss/vite`,
`vite-plugin-web-extension`, `vite-plugin-zip-file`, `rollup-plugin-analyzer`,
and the `@` → `<root>/src` alias.

## Manifest generation

`generateManifest(root)` merges `src/manifest.json` with `package.json`:

```json
{ "name": "<pkg.name>", "description": "<pkg.description>", "version": "<pkg.version>", ...src/manifest.json }
```

So `name`, `description` and `version` are never duplicated in the manifest -
bump the version in `package.json`. Manifest keys always win over the package
values (spread last).

## Publishing

Not published today: the package is `private` and named `@repo/extension-kit`
(an internal workspace scope). It is publishable in principle - every dependency
is a public npm package - but for npm you would want to:

1. Rename it to a public name (e.g. `vite-extension-kit`) and drop `"private": true`.
2. Add a build that emits JS + `.d.ts` (it ships TypeScript source today, which
   only bundler-based consumers like Vite can import).
3. Move `vite`, `@types/node`, `typescript` to `peerDependencies`/`devDependencies`
   as appropriate.
4. `npm publish`, then switch workspace apps from `workspace:*` to the registry
   version.
