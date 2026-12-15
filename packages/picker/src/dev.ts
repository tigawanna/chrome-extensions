/**
 * Dev-only element picker for Wails / webview frontends.
 *
 * ## Install
 *
 * ```
 * pnpm add @repo/picker        # inside this monorepo
 * pnpm add <published-name>    # once it is on npm
 * ```
 *
 * ## Wire it into the frontend entry (e.g. `src/main.tsx`)
 *
 * ```ts
 * if (import.meta.env.DEV) {
 *   void import("@repo/picker/dev").then(({ installPickerHotkeys }) => {
 *     installPickerHotkeys();
 *   });
 * }
 * ```
 *
 * Hotkeys: `Ctrl/Cmd+Shift+E` picks one element, `Ctrl/Cmd+Shift+L` starts
 * multi-select, `Ctrl+Alt+E` switches to multi-select while picking,
 * `Esc` (or the shortcut again) copies and exits, `Backspace` undoes the last
 * multi pick. Format and the last 10 picks persist in `localStorage` when
 * `chrome.storage` is unavailable.
 *
 * ## No package? Use the prebuilt IIFE instead
 *
 * 1. Build it: `pnpm --filter selector-x-ray build` →
 *    `apps/selector-x-ray/dist/picker.js`
 * 2. Copy that file into your project, e.g. `src/dev/picker.js`.
 * 3. Import its URL instead of its code:
 *
 *    ```ts
 *    import pickerUrl from "./picker.js?url";
 *    ```
 *
 *    `?url` is a Vite feature: the file is treated as a static asset and you
 *    get its served URL back, so the IIFE runs exactly as built instead of
 *    being parsed as a module.
 * 4. Inject it on demand:
 *
 *    ```ts
 *    const script = document.createElement("script");
 *    script.src = pickerUrl;
 *    document.documentElement.append(script);
 *    ```
 *
 *    Set `window.__selectorXRayMode = "multi"` before injecting to start in
 *    multi-select mode.
 */
import { startPicker } from "./picker";

function isHotkey(event: KeyboardEvent): "single" | "multi" | null {
  const modifier = event.ctrlKey || event.metaKey;
  if (!modifier || !event.shiftKey || event.altKey) return null;
  const key = event.key.toLowerCase();
  if (key === "e") return "single";
  if (key === "l") return "multi";
  return null;
}

/** Installs the dev hotkeys; returns an uninstall function. */
export function installPickerHotkeys(): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    const mode = isHotkey(event);
    if (!mode) return;
    event.preventDefault();
    // A picker is already running: the shortcut toggles it off.
    if (typeof window.__selectorXRayToggle === "function") {
      window.__selectorXRayToggle();
      return;
    }
    startPicker({ mode });
  };
  window.addEventListener("keydown", onKeyDown, true);
  return () => window.removeEventListener("keydown", onKeyDown, true);
}
