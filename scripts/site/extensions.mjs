import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const PRIVACY_FILES = ["privacy-policy.html", "privacy.html"];
export const EXTENSIONS_MARKER = "{{extensions}}";

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escapeHtml({ value }) {
  return value.replace(/[&<>"']/g, (char) => ENTITIES[char]);
}

function findPrivacyFile({ appDir }) {
  for (const name of PRIVACY_FILES) {
    const file = join(appDir, name);
    if (existsSync(file)) return file;
  }
  return null;
}

function humanize({ appName }) {
  return appName
    .split(/[-_]/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
}

function readTitle({ html, appName }) {
  const heading = html.match(/<h1[^>]*>\s*Privacy Policy\s+(?:for\s+)?(.+?)\s*<\/h1>/i);
  if (!heading) return humanize({ appName });
  const text = heading[1]
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .trim();
  return text || humanize({ appName });
}

function stripLeadingName({ description, name }) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return description.replace(new RegExp(`^${escaped}\\s*[-–—:]\\s*`), "");
}

function readOverrides({ siteDir }) {
  const file = join(siteDir, "extensions.json");
  if (!existsSync(file)) return {};
  return JSON.parse(readFileSync(file, "utf8"));
}

export function collectExtensions({ appsDir, siteDir }) {
  const overrides = readOverrides({ siteDir });
  const extensions = [];
  for (const entry of readdirSync(appsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const appDir = join(appsDir, entry.name);
    const packageFile = join(appDir, "package.json");
    const privacyFile = findPrivacyFile({ appDir });
    if (!privacyFile || !existsSync(packageFile)) continue;
    const pkg = JSON.parse(readFileSync(packageFile, "utf8"));
    const html = readFileSync(privacyFile, "utf8");
    const name = readTitle({ html, appName: entry.name });
    const description =
      overrides[entry.name]?.description ??
      stripLeadingName({
        description: pkg.description ?? "",
        name,
      });
    extensions.push({
      id: entry.name,
      name,
      privacyFile,
      description,
    });
  }
  return extensions.sort((a, b) => a.name.localeCompare(b.name));
}

export function renderCard({ extension }) {
  const name = escapeHtml({ value: extension.name });
  const description = extension.description
    ? `<p>${escapeHtml({ value: extension.description })}</p>`
    : "";
  return [
    "        <li>",
    `          <h2>${name}</h2>`,
    `          ${description}`,
    `          <a href="apps/${extension.id}/privacy.html">Privacy policy</a>`,
    "        </li>",
  ].join("\n");
}
