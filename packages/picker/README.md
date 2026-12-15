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

## API

```ts
import { startPicker } from "@repo/picker";

const handle = startPicker({ mode: "multi", format: "context" });
handle?.stop(); // copies the multi selection (or cancels a single pick)
```

`installPickerHotkeys()` (from `@repo/picker/dev`) binds
`Ctrl/Cmd+Shift+E` (pick one), `Ctrl/Cmd+Shift+L` (multi-select),
`Ctrl+Alt+E` (switch to multi while picking) and `Esc`/again to exit.

## Drop-in for a Wails / webview frontend

The full setup notes live in the JSDoc at the top of
[`src/dev.ts`](src/dev.ts). Short version:

```ts
// src/main.tsx - dev only, never ships in a production bundle
if (import.meta.env.DEV) {
  void import("@repo/picker/dev").then(({ installPickerHotkeys }) => {
    installPickerHotkeys();
  });
}
```

Without a package manager, build the IIFE (`pnpm --filter selector-x-ray build`
→ `apps/selector-x-ray/dist/picker.js`), copy it into the project, import it
with Vite's `?url` suffix and inject it as a `<script>` when needed. `?url`
returns the asset URL instead of parsing the file as a module, so the IIFE runs
exactly as built.

## Publishing

The package is `private` today and consumed through the pnpm workspace. To
publish: rename it to a public name (e.g. `selector-x-ray-picker` - the
extension app already owns `selector-x-ray`), drop `"private": true`, add a
`build` that emits JS + `.d.ts`, and `npm publish`. The extension and any Wails
app can then depend on the registry version instead of `workspace:*`.
