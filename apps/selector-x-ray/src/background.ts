import type { PickMode } from "@tigawanna/picker";
import { START_PICKING } from "./lib/messages";

const PICKER_FILE = "picker.js";
const MODE_KEY = "__selectorXRayMode";
const TOGGLE_KEY = "__selectorXRayToggle";

async function injectPicker({ tabId, mode }: { tabId: number; mode: PickMode }): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    func: (nextMode: string, modeKey: string) => {
      (globalThis as unknown as Record<string, unknown>)[modeKey] = nextMode;
    },
    args: [mode, MODE_KEY],
  });
  await chrome.scripting.executeScript({ target: { tabId }, files: [PICKER_FILE] });
}

async function startPicking({ mode }: { mode: PickMode }): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  try {
    // A picker is already running: the command toggles it off instead of stacking.
    const [toggle] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (toggleKey: string) => {
        const toggle = (globalThis as unknown as Record<string, unknown>)[toggleKey];
        if (typeof toggle !== "function") return false;
        (toggle as () => void)();
        return true;
      },
      args: [TOGGLE_KEY],
    });
    if (toggle?.result === true) return;
    await injectPicker({ tabId: tab.id, mode });
  } catch (error) {
    // chrome:// pages and the Web Store block injection; nothing to do there.
    console.warn("Selector X-Ray cannot pick on this page", error);
  }
}

chrome.commands.onCommand.addListener((command) => {
  if (command === "start-picking") void startPicking({ mode: "single" });
  if (command === "start-multi-picking") void startPicking({ mode: "multi" });
});

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  if (typeof message !== "object" || message === null) return false;
  const { type, mode } = message as { type?: string; mode?: PickMode };
  if (type !== START_PICKING) return false;
  void startPicking({ mode: mode === "multi" ? "multi" : "single" }).then(() =>
    sendResponse({ ok: true }),
  );
  return true;
});
