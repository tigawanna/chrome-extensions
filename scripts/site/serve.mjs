// Local preview for the GitHub Pages site: builds _site, serves it on
// http://127.0.0.1:4173, and reloads the browser when source files change.
import { existsSync, readdirSync, readFileSync, statSync, watch } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSite } from "./build.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const OUT = join(ROOT, "_site");
const PORT = Number(process.env.PORT ?? 4173);
const HOST = "127.0.0.1";
const RELOAD_PATH = "/__reload";
const RELOAD_SNIPPET = `<script>new EventSource("${RELOAD_PATH}").onmessage = () => location.reload();</script>`;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".map": "application/json",
};

const clients = new Set();

function notifyReload() {
  for (const response of clients) response.write("data: reload\n\n");
}

function sendFile({ response, file }) {
  const contentType = MIME[extname(file)] ?? "application/octet-stream";
  let body = readFileSync(file);
  if (contentType.startsWith("text/html")) {
    body = Buffer.from(body.toString("utf8").replace("</body>", `${RELOAD_SNIPPET}</body>`));
  }
  response.writeHead(200, { "content-type": contentType, "cache-control": "no-store" });
  response.end(body);
}

function handleRequest({ request, response }) {
  const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  if (pathname === RELOAD_PATH) {
    response.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-store",
      connection: "keep-alive",
    });
    response.write(": connected\n\n");
    clients.add(response);
    request.on("close", () => clients.delete(response));
    return;
  }

  const relative = normalize(pathname)
    .replace(/^(\.\.[/\\])+/, "")
    .replace(/^\/+/, "");
  let file = join(OUT, relative);
  if (!file.startsWith(OUT)) {
    response.writeHead(403).end("Forbidden");
    return;
  }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!existsSync(file)) {
    response.writeHead(404, { "content-type": "text/plain" });
    response.end("Not found");
    return;
  }
  sendFile({ response, file });
}

function watchSources() {
  for (const target of [join(ROOT, "site"), join(ROOT, "scripts", "site")]) {
    watch(target, { recursive: true }, () => scheduleRebuild());
  }

  const appsDir = join(ROOT, "apps");
  for (const entry of readdirSync(appsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    watch(join(appsDir, entry.name), (_event, filename) => {
      if (
        filename === "privacy-policy.html" ||
        filename === "privacy.html" ||
        filename === "package.json"
      ) {
        scheduleRebuild();
      }
    });
  }
}

let timer;
let rebuilding = false;
let pending = false;

function scheduleRebuild() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (rebuilding) {
      pending = true;
      return;
    }
    rebuilding = true;
    try {
      await buildSite();
      notifyReload();
    } catch (error) {
      console.error("Rebuild failed:", error);
    } finally {
      rebuilding = false;
      if (pending) {
        pending = false;
        scheduleRebuild();
      }
    }
  }, 200);
}

await buildSite();
watchSources();

createServer((request, response) => {
  try {
    handleRequest({ request, response });
  } catch (error) {
    console.error(error);
    response.writeHead(500, { "content-type": "text/plain" }).end("Server error");
  }
}).listen(PORT, HOST, () => {
  console.log(`\nPreview: http://${HOST}:${PORT}/`);
  console.log("Watching site/ and scripts/site/ — edits rebuild automatically.\n");
});
