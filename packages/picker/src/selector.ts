// CSS selector engine: prefer the shortest, most readable, verified-unique
// selector for an element.

const MAX_CLASSES = 4;

const JUNK_PATTERNS = [
  /^(css|sc|jsx|svelte|emotion|styled|jss|tw|chakra)-/i,
  /^Mui[A-Z]/,
  /^makeStyles-/,
  /^_[a-z0-9]+$/i,
];

function looksHashed(name: string): boolean {
  // Patterns borrowed from Pluck's engine: emotion/JSX scoped names, generic
  // hash runs, pure hex and pure digits.
  if (/^e[a-z0-9]{8,}$/i.test(name) && /\d/.test(name)) return true;
  if (/^jsx-\d+$/.test(name)) return true;
  if (/^[a-z]{1,4}[-_]?[a-f0-9]{6,}$/i.test(name) && /\d/.test(name)) return true;
  if (/^[a-f0-9]{6,}$/i.test(name)) return true;
  if (/^\d+$/.test(name)) return true;
  // Utility-style names carry structure (`text-2xl`, `bg-base-200/25`,
  // `hover:text-primary`); only separator-less mixed letter/digit runs look
  // like generated hashes (`1a2b3c`).
  if (/[-_:./]/.test(name)) return false;
  return /^[a-z0-9]{6,}$/i.test(name) && /[a-z]/i.test(name) && /\d/.test(name);
}

/** True for class names a human could have written and an agent can grep for. */
export function isStableClass(name: string): boolean {
  if (!name || name.length > 40) return false;
  if (JUNK_PATTERNS.some((pattern) => pattern.test(name))) return false;
  return !looksHashed(name);
}

/** Cuts a generated tail off an id/testid: `googleOAuthButton_5e6e...` -> `googleOAuthButton`. */
function semanticPrefix(value: string): string {
  const generated = value.match(/[-_](?=[0-9a-f]{6,}[-_]?|[0-9]{3,}$)/i);
  if (!generated || generated.index === undefined) return value;
  return value.slice(0, generated.index);
}

function attrValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function attributeVariant({
  tag,
  name,
  value,
}: {
  tag: string;
  name: string;
  value: string;
}): string {
  const prefix = semanticPrefix(value);
  if (prefix !== value && prefix.length >= 3) return `${tag}[${name}^="${attrValue(prefix)}"]`;
  return `${tag}[${name}="${attrValue(value)}"]`;
}

/** Candidate steps for one element, most descriptive first. */
function stepVariants(element: Element): string[] {
  const tag = element.localName;
  const variants: string[] = [];
  const attributes: string[] = [];

  const id = element.id;
  if (id) {
    const prefix = semanticPrefix(id);
    if (prefix === id) variants.push(`${tag}#${CSS.escape(id)}`);
    else if (prefix.length >= 3) attributes.push(`${tag}[id^="${attrValue(prefix)}"]`);
  }

  const ariaLabel = element.getAttribute("aria-label");
  if (ariaLabel) attributes.push(`${tag}[aria-label="${attrValue(ariaLabel)}"]`);

  const testId = element.getAttribute("data-testid") ?? element.getAttribute("data-test-id");
  if (testId) attributes.push(attributeVariant({ tag, name: "data-testid", value: testId }));

  const dataTest =
    element.getAttribute("data-test") ??
    element.getAttribute("data-cy") ??
    element.getAttribute("data-qa");
  if (dataTest) attributes.push(`${tag}[data-test="${attrValue(dataTest)}"]`);

  const title = element.getAttribute("title");
  if (title && title.length <= 60) attributes.push(`${tag}[title="${attrValue(title)}"]`);

  const href = element.getAttribute("href");
  if (href && href.length <= 100) attributes.push(`${tag}[href="${attrValue(href)}"]`);

  const name = element.getAttribute("name");
  if (name) attributes.push(`${tag}[name="${attrValue(name)}"]`);

  const placeholder = element.getAttribute("placeholder");
  if (placeholder) attributes.push(`${tag}[placeholder="${attrValue(placeholder)}"]`);

  const classes = Array.from(element.classList)
    .filter(isStableClass)
    .slice(0, MAX_CLASSES)
    .map((className) => `.${CSS.escape(className)}`)
    .join("");

  // Most detail first: a semantic anchor plus the styling classes, then each
  // part alone, then the bare tag.
  for (const attribute of attributes) {
    if (classes) variants.push(`${attribute}${classes}`);
    variants.push(attribute);
  }
  variants.push(`${tag}${classes}`);
  variants.push(tag);

  return [...new Set(variants)];
}

function isUnique({ selector, element }: { selector: string; element: Element }): boolean {
  try {
    const nodes = document.querySelectorAll(selector);
    // Exactly one match is not enough: it must be the element we started from.
    return nodes.length === 1 && nodes[0] === element;
  } catch {
    return false;
  }
}

/** A selector with a class, id or attribute beats one made of tags and positions. */
function isDescriptive(selector: string): boolean {
  return /[.#[]/.test(selector);
}

function nthOfType(element: Element): string {
  const parent = element.parentElement;
  if (!parent) return "";
  const siblings = Array.from(parent.children).filter(
    (child) => child.localName === element.localName,
  );
  if (siblings.length <= 1) return "";
  return `:nth-of-type(${siblings.indexOf(element) + 1})`;
}

export function buildSelector(element: Element): string {
  if (element === document.documentElement) return "html";

  const parts: string[] = [];
  let node: Element | null = element;
  let fallback = "";

  while (node && node !== document.documentElement) {
    const variants = stepVariants(node);
    const nth = nthOfType(node);
    const steps = nth ? [...variants, ...variants.map((variant) => `${variant}${nth}`)] : variants;

    let step: string | null = null;
    for (const candidateStep of steps) {
      const candidate = [candidateStep, ...parts].join(" > ");
      if (!isUnique({ selector: candidate, element })) continue;
      if (isDescriptive(candidate)) return candidate;
      fallback ||= candidate;
      step = candidateStep;
      break;
    }

    parts.unshift(step ?? steps[steps.length - 1]);
    node = node.parentElement;
  }

  return fallback || ["html", ...parts].join(" > ");
}
