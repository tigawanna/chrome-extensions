# @tigawanna/picker

The element picker behind Selector X-Ray: hover-highlight, keyboard navigation,
verified-unique CSS selectors, multi-select, and agent-ready context output.
Framework-free, no Chrome API required - it falls back to `localStorage` and
`execCommand` outside an extension.

```
src/
  picker.ts    startPicker() - the picking state machine
  selector.ts  the selector engine (attributes, stable classes, uniqueness)
  overlay.ts   highlight box, numbered marks, status/toast in a shadow root
  output.ts    selector / +context / full computed-style formatting
  storage.ts   format + last 10 picks (chrome.storage, or localStorage)
  dev.ts       installPickerHotkeys() for dev servers and webviews
  embed.ts     IIFE entry used by the extension's injected picker.js
```

## Setup in Vite

Vite is the primary target: in this workspace the package ships TypeScript
source with ESM exports, and Vite transpiles it directly - no build step, no CSS
import, no `vite.config.ts` changes. The npm tarball ships the built `dist/`
instead, which Vite consumes the same way.

### 1. Add the dependency

```jsonc
// inside this monorepo
"dependencies": { "@tigawanna/picker": "workspace:*" }

// a project on the same machine, outside the workspace
"dependencies": { "@tigawanna/picker": "link:../../chrome-extensions/packages/picker" }

// once published to npm instead
pnpm add @tigawanna/picker
```

### 2. Start the picker

```ts
import { startPicker } from "@tigawanna/picker";

const handle = startPicker({ mode: "multi", format: "context" });
handle?.stop(); // copies the multi selection (or cancels a single pick)
```

### 3. Or install the dev hotkeys

`installPickerHotkeys()` binds `Ctrl/Cmd+Shift+E` (pick one),
`Ctrl/Cmd+Shift+L` (multi-select), `Ctrl+Alt+E` (switch to multi while picking)
and `Esc`/again to exit:

```ts
// src/main.tsx - dev only, dead-code eliminated from production builds
if (import.meta.env.DEV) {
  void import("@tigawanna/picker/dev").then(({ installPickerHotkeys }) => {
    installPickerHotkeys();
  });
}
```

### Vite notes

- **No CSS to wire up.** The overlay lives in a shadow root with inline styles,
  so Tailwind (or any host page CSS) cannot interfere - nothing to add to your
  stylesheet.
- **React is only a peer for the hooks.** The index re-exports `use-mobile`,
  `use-theme` and `use-debounce`; if you want a React-free graph import the
  subpath instead: `import { startPicker } from "@tigawanna/picker/picker"`.
- **HMR works** - it is plain ESM with no side effects on import (only
  `embed.ts` starts anything, and you opt into that explicitly).
- **`?url` for a zero-dependency drop-in.** Build the IIFE
  (`pnpm --filter selector-x-ray build` → `apps/selector-x-ray/dist/picker.js`),
  copy it into the project, and let Vite serve it as an asset:

  ```ts
  import pickerUrl from "./picker.js?url";

  const script = document.createElement("script");
  script.src = pickerUrl; // ?url returns the asset URL, so the IIFE runs as built
  document.documentElement.append(script);
  ```

  Set `window.__selectorXRayMode = "multi"` before injecting to start in
  multi-select mode.

## API

```ts
startPicker(options?: { mode?: "single" | "multi"; format?: "selector" | "context" | "full" }): PickerHandle | null
```

Returns `null` when a picker is already running. `PickerHandle.stop()` exits:
copies the multi selection, cancels a single pick.

## Drop-in for a Wails / webview frontend

The full setup notes live in the JSDoc at the top of
[`src/dev.ts`](src/dev.ts) - the short version is the hotkey block above. The
picker needs no browser-extension APIs, so it runs unchanged inside a Wails
webview, Electron, or a plain page.

## Publishing

The package publishes as `@tigawanna/picker`. `pnpm build` (`vp pack`) emits ESM
plus `.d.ts` into `dist/`. Inside the workspace `exports` points at `src/`, so
apps keep HMR and type-check against source; `publishConfig` points the published
package at `dist/`. Publish with `pnpm publish`, which applies `publishConfig`
(`npm publish` would ship the source exports):

```sh
pnpm --filter @tigawanna/picker build
pnpm --filter @tigawanna/picker publish
```

The extension and any Wails app can then depend on the registry version instead
of `workspace:*`.
