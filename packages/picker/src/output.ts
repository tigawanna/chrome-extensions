import type { OutputFormat } from "./types";

const MAX_TEXT = 120;
const MAX_TAG = 500;

function openingTag(element: Element): string {
  const clone = element.cloneNode(false) as Element;
  return clone.outerHTML.replace(/\s+/g, " ").slice(0, MAX_TAG);
}

function elementText(element: Element): string {
  return (element.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, MAX_TEXT);
}

const STYLE_KEYS = [
  "display",
  "color",
  "background-color",
  "font-family",
  "font-size",
  "font-weight",
  "line-height",
  "padding",
  "border",
  "border-radius",
  "gap",
];

function rgbToHex(value: string): string {
  const match = /^rgba?\(([^)]+)\)$/.exec(value);
  if (!match) return value;
  const parts = match[1].split(",").map((part) => part.trim());
  const red = Number.parseInt(parts[0], 10);
  const green = Number.parseInt(parts[1], 10);
  const blue = Number.parseInt(parts[2], 10);
  const alpha = parts.length > 3 ? Number.parseFloat(parts[3]) : 1;
  if ([red, green, blue].some(Number.isNaN)) return value;
  if (alpha === 0) return "transparent";
  const hex = [red, green, blue].map((channel) => channel.toString(16).padStart(2, "0")).join("");
  return alpha < 1 ? value : `#${hex}`;
}

function collapseBox(sides: string[]): string {
  const [top, right, bottom, left] = sides;
  if (top === right && right === bottom && bottom === left) return top;
  if (top === bottom && left === right) return `${top} ${right}`;
  return `${top} ${right} ${bottom} ${left}`;
}

function styleFact({
  computed,
  key,
}: {
  computed: CSSStyleDeclaration;
  key: string;
}): string | null {
  if (key === "color" || key === "background-color") {
    return `${key}: ${rgbToHex(computed.getPropertyValue(key))}`;
  }
  if (key === "padding") {
    const sides = [
      computed.paddingTop,
      computed.paddingRight,
      computed.paddingBottom,
      computed.paddingLeft,
    ];
    return `padding: ${collapseBox(sides)}`;
  }
  const value = computed.getPropertyValue(key);
  return value ? `${key}: ${value}` : null;
}

function keyStyles(element: Element): string {
  const computed = getComputedStyle(element);
  return STYLE_KEYS.map((key) => styleFact({ computed, key }))
    .filter((fact): fact is string => fact !== null)
    .join("; ");
}

export function formatOutput({
  element,
  selector,
  format,
}: {
  element: Element;
  selector: string;
  format: OutputFormat;
}): string {
  if (format === "selector") return selector;

  const lines = [selector, openingTag(element)];
  const text = elementText(element);
  if (text) lines.push(`text: "${text}"`);
  if (format === "full") lines.push(`styles: ${keyStyles(element)}`);
  return lines.join("\n");
}
