// Highlight box + label + selection marks + status/toast, isolated from page
// styles in a shadow root.
import { isStableClass } from "./selector";

export interface Overlay {
  move(target: Element): void;
  /** Repositions the box and every mark, e.g. after a scroll. */
  repaint(): void;
  mark(target: Element, index: number): void;
  unmarkLast(): void;
  clearMarks(): void;
  status(message: string | null): void;
  toast(message: string): void;
  destroy(): void;
}

interface Mark {
  element: Element;
  node: HTMLElement;
}

function describe(element: Element): string {
  const id = element.id && !/\s/.test(element.id) ? `#${element.id}` : "";
  const classes = Array.from(element.classList)
    .filter(isStableClass)
    .slice(0, 4)
    .map((className) => `.${className}`)
    .join("");
  const rect = element.getBoundingClientRect();
  const dims = `${Math.round(rect.width)}×${Math.round(rect.height)}`;
  const text = (element.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  const label = `${element.localName}${id}${classes} · ${dims}`;
  return text ? `${label} · "${text}"` : label;
}

function rectStyle(element: Element): Record<string, string> {
  const rect = element.getBoundingClientRect();
  return {
    top: `${rect.top}px`,
    left: `${rect.left}px`,
    width: `${Math.max(0, rect.width)}px`,
    height: `${Math.max(0, rect.height)}px`,
  };
}

const boxStyle = {
  position: "fixed",
  pointerEvents: "none",
  border: "2px solid #38bdf8",
  borderRadius: "2px",
  background: "rgba(56, 189, 248, 0.12)",
  transition: "none",
} as const;

const labelStyle = {
  position: "fixed",
  pointerEvents: "none",
  maxWidth: "60vw",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  padding: "2px 6px",
  borderRadius: "3px",
  background: "#0b1220",
  color: "#f8fafc",
  font: "11px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace",
} as const;

const markStyle = {
  position: "fixed",
  pointerEvents: "none",
  border: "1px dashed #f59e0b",
  borderRadius: "2px",
  background: "rgba(245, 158, 11, 0.08)",
} as const;

const chipStyle = {
  position: "absolute",
  top: "-8px",
  left: "-8px",
  minWidth: "14px",
  height: "14px",
  padding: "0 3px",
  borderRadius: "7px",
  background: "#f59e0b",
  color: "#1c1917",
  font: "10px/14px ui-monospace, SFMono-Regular, Menlo, monospace",
  textAlign: "center",
} as const;

const pillStyle = {
  position: "fixed",
  left: "50%",
  transform: "translateX(-50%)",
  pointerEvents: "none",
  padding: "6px 10px",
  borderRadius: "6px",
  background: "#0b1220",
  color: "#f8fafc",
  font: "12px/1.4 system-ui, sans-serif",
  whiteSpace: "nowrap",
} as const;

const toastStyle = {
  ...pillStyle,
  bottom: "52px",
  boxShadow: "0 8px 24px rgba(0, 0, 0, 0.35)",
} as const;

const statusStyle = {
  ...pillStyle,
  bottom: "16px",
} as const;

function styled(tag: string, style: Record<string, string>): HTMLElement {
  const element = document.createElement(tag);
  Object.assign(element.style, style);
  return element;
}

export function createOverlay(): Overlay {
  const host = document.createElement("selector-x-ray-overlay");
  // The max z-index and the display/visibility locks MUST live on the host with
  // !important: the page could otherwise paint over us or hide the custom
  // element with rules like `:not(:defined) { display: none }`.
  host.style.cssText = [
    "position: fixed",
    "top: 0",
    "left: 0",
    "width: 0",
    "height: 0",
    "margin: 0",
    "padding: 0",
    "border: 0",
    "z-index: 2147483647",
    "display: block",
    "visibility: visible",
    "opacity: 1",
    "pointer-events: none",
    "transform: none",
    "filter: none",
    "clip-path: none",
  ]
    .map((declaration) => `${declaration} !important`)
    .join("; ");

  const shadow = host.attachShadow({ mode: "closed" });
  const box = styled("div", boxStyle);
  const label = styled("div", labelStyle);
  shadow.append(box, label);
  document.documentElement.append(host);

  const marks: Mark[] = [];
  let boxTarget: Element | null = null;
  let statusElement: HTMLElement | null = null;
  let toastElement: HTMLElement | null = null;

  const paintBox = (): void => {
    if (!boxTarget) return;
    Object.assign(box.style, rectStyle(boxTarget));
    label.textContent = describe(boxTarget);
    const rect = boxTarget.getBoundingClientRect();
    const above = rect.top > 24;
    Object.assign(label.style, {
      top: `${above ? rect.top - 20 : rect.bottom + 4}px`,
      left: `${Math.max(0, rect.left)}px`,
    });
  };

  const paintMark = (mark: Mark): void => {
    Object.assign(mark.node.style, rectStyle(mark.element));
  };

  return {
    move(target: Element) {
      boxTarget = target;
      paintBox();
    },

    repaint() {
      paintBox();
      for (const mark of marks) paintMark(mark);
    },

    mark(target: Element, index: number) {
      const node = styled("div", markStyle);
      const chip = styled("span", chipStyle);
      chip.textContent = String(index);
      node.append(chip);
      shadow.append(node);
      const mark = { element: target, node };
      marks.push(mark);
      paintMark(mark);
    },

    unmarkLast() {
      marks.pop()?.node.remove();
    },

    clearMarks() {
      for (const mark of marks.splice(0)) mark.node.remove();
    },

    status(message: string | null) {
      if (message === null) {
        statusElement?.remove();
        statusElement = null;
        return;
      }
      if (!statusElement) {
        statusElement = styled("div", statusStyle);
        shadow.append(statusElement);
      }
      statusElement.textContent = message;
    },

    toast(message: string) {
      toastElement?.remove();
      toastElement = styled("div", toastStyle);
      toastElement.textContent = message;
      shadow.append(toastElement);
      const element = toastElement;
      window.setTimeout(() => element.remove(), 1600);
    },

    destroy() {
      host.remove();
    },
  };
}
