// Builds the GitHub Pages site into _site: a root hub page listing every app
// that has a privacy page, plus that page copied to _site/apps/<app>/privacy.html.
// Run with `node scripts/site/build.mjs` (also used by the Pages workflow).
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { copyCreditBundle } from "./credit.mjs";
import { EXTENSIONS_MARKER, collectExtensions, renderCard } from "./extensions.mjs";
import { preparePrivacyPage } from "./privacy-page.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const APPS = join(ROOT, "apps");
const SITE = join(ROOT, "site");
const OUT = join(ROOT, "_site");

function copySiteAssets() {
  for (const entry of readdirSync(SITE, { withFileTypes: true })) {
    if (entry.name === "index.html" || entry.name === "extensions.json") continue;
    const target = join(OUT, entry.name);
    if (entry.isDirectory()) {
      mkdirSync(target, { recursive: true });
      for (const child of readdirSync(join(SITE, entry.name))) {
        copyFileSync(join(SITE, entry.name, child), join(target, child));
      }
    } else if (entry.isFile()) {
      copyFileSync(join(SITE, entry.name), target);
    }
  }
}

export async function buildSite() {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  const extensions = collectExtensions({ appsDir: APPS, siteDir: SITE });
  const template = readFileSync(join(SITE, "index.html"), "utf8");
  if (!template.includes(EXTENSIONS_MARKER)) {
    throw new Error(`site/index.html is missing the ${EXTENSIONS_MARKER} marker`);
  }

  const cards = extensions.map((extension) => renderCard({ extension }));
  const list = cards.length > 0 ? cards.join("\n") : "        <li><p>No extensions yet.</p></li>";
  writeFileSync(join(OUT, "index.html"), template.replace(EXTENSIONS_MARKER, list));

  for (const extension of extensions) {
    const targetDir = join(OUT, "apps", extension.id);
    mkdirSync(targetDir, { recursive: true });
    const html = readFileSync(extension.privacyFile, "utf8");
    writeFileSync(join(targetDir, "privacy.html"), preparePrivacyPage({ html }));
  }

  copySiteAssets();
  await copyCreditBundle({ outDir: OUT });

  console.log(`Built ${extensions.length} privacy page(s) into _site/`);
  for (const extension of extensions) {
    console.log(`  apps/${extension.id}/privacy.html`);
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) await buildSite();
