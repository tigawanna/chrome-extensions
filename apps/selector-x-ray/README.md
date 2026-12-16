# Selector X-Ray

Copy any element's unique CSS selector - for pasting into an AI agent.

Hit a hotkey, click an element, and an agent-ready selector lands on your
clipboard. It combines semantic anchors (`#id`, `[data-test]`, `[aria-label]`,
`[name]`, `[href]`) with the element's readable classes, and every selector is
verified against the live DOM before it is offered.

## Features

- **Single pick** - `Ctrl+Shift+E` (`Cmd+Shift+E` on Mac) or the toolbar button.
- **Multi-select** - `Ctrl+Shift+L` (or `Ctrl+Alt+E` while picking) collects
  elements with numbered marks and copies them as a JSON array.
- **Keyboard refinement** - `↑` parent, `↓` first child, `Enter` pick,
  `Backspace` undo the last multi pick, `Esc` exit.
- **Three output formats** - `Selector`, `+ Context` (selector, opening tag,
  text) and `Full` (adds computed styles as hex colors and collapsed padding).
- **History** - the last 10 picks stay in the popup, click one to copy again.
- **Selector engine** - filters machine-generated classes, escapes identifiers,
  preserves SVG tag casing, adds ancestors and `:nth-of-type` only when needed.

## Permissions (the point of this build)

| Permission  | Why                                                                                             |
| ----------- | ----------------------------------------------------------------------------------------------- |
| `activeTab` | Access to the current tab only, granted when you press the shortcut or click the toolbar button |
| `scripting` | Inject the picker on demand                                                                     |
| `storage`   | Format preference and the last 10 picks                                                         |

No host permissions, no content scripts, no network code. The picker is injected
only when you invoke it and is gone when you pick or press Esc. See
[privacy-policy.html](privacy-policy.html).

## Use

Single pick:

1. `Ctrl+Shift+E` (`Cmd+Shift+E` on Mac) or the toolbar button.
2. Hover to highlight; `↑` parent, `↓` first child.
3. Click or `Enter` to copy. `Esc` cancels.

Multi-select:

1. `Ctrl+Shift+L` (`Cmd+Shift+L` on Mac) or the "Multi-select" button.
   While picking, `Ctrl+Alt+E` switches to multi-select too - Chrome does not
   allow `Ctrl+Alt+E` as a global command, only inside the picker.
2. Click or `Enter` to add each element; numbered marks show the selection.
   `Backspace` removes the last one.
3. `Esc` - or the shortcut again - copies everything selected as a JSON array
   and exits.

Formats (popup): `Selector`, `+ Context` (selector, opening tag, text), `Full`
(adds computed styles).

If a shortcut shows as "not set", another extension or Chrome already owns it -
assign one at `chrome://extensions/shortcuts` (the popup links there).

## Architecture

The extension is thin; the picker is `@tigawanna/picker` in this monorepo:

- `src/background.ts` - service worker: shortcut/command handling, injects
  `picker.js` into the active tab via `chrome.scripting`.
- `src/picker-entry.ts` - injected entry (`import "@tigawanna/picker/embed"`).
- `src/popup/` - settings and history UI (`@repo/ui` components).
- `packages/picker/` - the selector engine, overlay, output formatting,
  multi-select state machine and storage adapter (works in any page, falls back
  to `localStorage` outside an extension).

## Build

```bash
pnpm --filter selector-x-ray build
```

`vite build` produces the extension in `dist/`; `scripts/build-picker.mjs` then
bundles `src/picker-entry.ts` into `dist/picker.js` as a self-contained IIFE -
the file injected via `chrome.scripting.executeScript`.

Load it with `chrome://extensions` -> Developer mode -> Load unpacked ->
`apps/selector-x-ray/dist`.
