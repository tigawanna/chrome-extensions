import { copyToClipboard } from "@repo/libs/clipboard";
import { createOverlay } from "./overlay";
import { formatOutput } from "./output";
import { buildSelector } from "./selector";
import { getFormat, pushHistory } from "./storage";
import type { OutputFormat, PickMode } from "./types";

export interface PickerHandle {
  /** Exits: copies the multi selection, cancels a single pick. */
  stop(): void;
}

export interface StartPickerOptions {
  mode?: PickMode;
  /** Defaults to the format saved in storage (or "context"). */
  format?: OutputFormat;
}

function makeId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function textOf(element: Element): string {
  return (element.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
}

function elementFromEvent(event: MouseEvent): Element | null {
  const target = event.composedPath()[0];
  return target instanceof Element ? target : null;
}

function isModeChord(event: KeyboardEvent): boolean {
  return (event.ctrlKey || event.metaKey) && event.altKey && event.key.toLowerCase() === "e";
}

async function saveRecord({
  element,
  selector,
  output,
  format,
}: {
  element: Element;
  selector: string;
  output: string;
  format: OutputFormat;
}): Promise<void> {
  await pushHistory({
    id: makeId(),
    format,
    output,
    selector,
    tag: element.localName,
    text: textOf(element),
    pageUrl: location.href,
    createdAt: Date.now(),
  });
}

/**
 * Starts the picker. Returns null when one is already running.
 *
 * Single mode copies one element on click/Enter. Multi mode collects elements
 * (numbered marks) and copies them as a JSON array when it exits.
 */
export function startPicker(options: StartPickerOptions = {}): PickerHandle | null {
  if (window.__selectorXRayActive) return null;
  window.__selectorXRayActive = true;

  let multi = options.mode === "multi";
  const overlay = createOverlay();
  // Read the saved format once; caching it lets the clipboard write happen
  // synchronously inside the click gesture (Babel-free async reads can lose it).
  let resolvedFormat: OutputFormat = options.format ?? "context";
  if (!options.format) {
    void getFormat().then((value) => {
      resolvedFormat = value;
    });
  }
  const selected: Element[] = [];
  let current: Element = document.body;
  let scrollRaf = 0;

  const previousCursor = document.documentElement.style.cursor;
  const previousUserSelect = document.documentElement.style.userSelect;
  document.documentElement.style.cursor = "crosshair";
  document.documentElement.style.userSelect = "none";

  const swallow = (event: Event): void => {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  };

  const repaint = (): void => {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      overlay.repaint();
    });
  };

  const cleanup = (): void => {
    window.removeEventListener("mousemove", handleMouseMove, true);
    window.removeEventListener("click", handleClick, true);
    window.removeEventListener("keydown", handleKeyDown, true);
    window.removeEventListener("mousedown", swallow, true);
    window.removeEventListener("mouseup", swallow, true);
    window.removeEventListener("pointerdown", swallow, true);
    window.removeEventListener("pointerup", swallow, true);
    window.removeEventListener("dblclick", swallow, true);
    window.removeEventListener("auxclick", swallow, true);
    window.removeEventListener("contextmenu", swallow, true);
    window.removeEventListener("scroll", repaint, { capture: true });
    window.removeEventListener("resize", repaint, { capture: true });
    if (scrollRaf) cancelAnimationFrame(scrollRaf);
    document.documentElement.style.cursor = previousCursor;
    document.documentElement.style.userSelect = previousUserSelect;
    delete window.__selectorXRayActive;
    delete window.__selectorXRayToggle;
  };

  const cancel = (): void => {
    cleanup();
    overlay.destroy();
  };

  const statusText = (): string =>
    selected.length === 0
      ? "Multi-select · click elements · Esc to copy"
      : `${selected.length} selected · Esc to copy · Backspace to undo`;

  const finishSingle = async (element: Element): Promise<void> => {
    cleanup();
    const selector = buildSelector(element);
    const output = formatOutput({ element, selector, format: resolvedFormat });
    const copied = await copyToClipboard(output);
    overlay.toast(copied ? `Copied ${selector}` : "Copy failed");
    if (copied) await saveRecord({ element, selector, output, format: resolvedFormat });
    window.setTimeout(() => overlay.destroy(), 1800);
  };

  const finishMulti = async (): Promise<void> => {
    cleanup();
    if (selected.length === 0) {
      overlay.destroy();
      return;
    }
    const blocks = selected.map((element) => {
      const selector = buildSelector(element);
      return {
        element,
        selector,
        output: formatOutput({ element, selector, format: resolvedFormat }),
      };
    });
    const output = JSON.stringify(
      blocks.map((block) => block.output),
      null,
      2,
    );
    const copied = await copyToClipboard(output);
    overlay.toast(
      copied ? `Copied ${blocks.length} selector${blocks.length === 1 ? "" : "s"}` : "Copy failed",
    );
    if (copied) {
      for (const block of blocks) await saveRecord({ ...block, format: resolvedFormat });
    }
    overlay.status(null);
    window.setTimeout(() => overlay.destroy(), 1800);
  };

  const stop = (): void => {
    if (multi) void finishMulti();
    else cancel();
  };
  window.__selectorXRayToggle = stop;

  const highlight = (element: Element): void => {
    current = element;
    overlay.move(element);
  };

  const addToSelection = (element: Element): void => {
    if (selected.includes(element)) return;
    selected.push(element);
    overlay.mark(element, selected.length);
    overlay.status(statusText());
  };

  const undoLast = (): void => {
    selected.pop();
    overlay.unmarkLast();
    overlay.status(statusText());
  };

  const enterMulti = (): void => {
    multi = true;
    overlay.status(statusText());
  };

  function handleMouseMove(event: MouseEvent): void {
    const target = elementFromEvent(event);
    if (target) highlight(target);
  }

  function handleClick(event: MouseEvent): void {
    swallow(event);
    const target = elementFromEvent(event) ?? current;
    if (multi) addToSelection(target);
    else void finishSingle(target);
  }

  function handleKeyDown(event: KeyboardEvent): void {
    if (isModeChord(event)) {
      event.preventDefault();
      event.stopPropagation();
      if (multi) void finishMulti();
      else enterMulti();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      stop();
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      if (multi) addToSelection(current);
      else void finishSingle(current);
      return;
    }
    if (event.key === "Backspace" && multi) {
      event.preventDefault();
      event.stopPropagation();
      undoLast();
      return;
    }
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      const next = event.key === "ArrowUp" ? current.parentElement : current.firstElementChild;
      if (next) highlight(next);
    }
  }

  window.addEventListener("mousemove", handleMouseMove, true);
  window.addEventListener("click", handleClick, true);
  window.addEventListener("keydown", handleKeyDown, true);
  // Swallow the rest of the pointer noise so the page never reacts to the
  // click that is meant to select an element.
  window.addEventListener("mousedown", swallow, true);
  window.addEventListener("mouseup", swallow, true);
  window.addEventListener("pointerdown", swallow, true);
  window.addEventListener("pointerup", swallow, true);
  window.addEventListener("dblclick", swallow, true);
  window.addEventListener("auxclick", swallow, true);
  window.addEventListener("contextmenu", swallow, true);
  window.addEventListener("scroll", repaint, { capture: true, passive: true });
  window.addEventListener("resize", repaint, { capture: true, passive: true });
  overlay.move(current);
  if (multi) overlay.status(statusText());

  return { stop };
}
