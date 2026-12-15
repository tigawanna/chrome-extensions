# @repo/picker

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

Vite is the primary target: this package ships TypeScript source with ESM
exports, and Vite transpiles it directly - no build step, no CSS import, no
`vite.config.ts` changes.

### 1. Add the dependency

```jsonc
// inside this monorepo
"dependencies": { "@repo/picker": "workspace:*" }

// a project on the same machine, outside the workspace
"dependencies": { "@repo/picker": "link:../../chrome-extensions/packages/picker" }

// once published to npm instead
pnpm add @repo/picker
```

### 2. Start the picker

```ts
import { startPicker } from "@repo/picker";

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
  void import("@repo/picker/dev").then(({ installPickerHotkeys }) => {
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
  subpath instead: `import { startPicker } from "@repo/picker/picker"`.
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

The package is `private` today and consumed through the pnpm workspace. To
publish: rename it to a public name (e.g. `selector-x-ray-picker` - the
extension app already owns `selector-x-ray`), drop `"private": true`, add a
`build` that emits JS + `.d.ts`, and `npm publish`. The extension and any Wails
app can then depend on the registry version instead of `workspace:*`.
