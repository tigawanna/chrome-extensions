# Chrome Extensions Monorepo

A pnpm + Turborepo workspace for my Chrome extensions. Each extension is an app; shared logic lives in packages.

## Layout

```
apps/
  chrome-requests-visualizer/   DevTools network inspector: N+1 detection, JWT decode, replay
  trello-agent-context/         DevTools Trello card capture -> Markdown/JSON export
  linkedin-job-collector/       Saves LinkedIn job descriptions locally, ready to sync
  scalearmy-job-tracker/        Tracks seen / applied Scale Army jobs
  selector-x-ray/               Copy any element's unique CSS selector; no host permissions
packages/
  ui/                           @repo/ui - shadcn/ui components, theme provider
  libs/                         @repo/libs - request types, JWT/URL/format helpers, chrome.storage, hooks
  picker/                       @tigawanna/picker - element picker (selectors, multi-select); embeddable in webviews
  db/                           @repo/db - Dexie settings + TanStack DB request store
  extension-kit/                @repo/extension-kit - shared Vite config for extension builds
  typescript-config/            @repo/typescript-config - base tsconfigs
```

## Quick start

```bash
pnpm install
pnpm build          # or: pnpm dev
```

Load an extension from `apps/<app>/dist` via `chrome://extensions` -> Developer mode -> Load unpacked.

## Commands

| Command             | What it does                                       |
| ------------------- | -------------------------------------------------- |
| `pnpm build`        | Build every extension (`turbo run build`)          |
| `pnpm dev`          | Run every extension's Vite dev server              |
| `pnpm check-types`  | `tsc --noEmit` in every app and package            |
| `pnpm lint`         | `vp lint --deny-warnings` + package boundary check |
| `pnpm format`       | `vp fmt`                                           |
| `pnpm quality`      | lint + format through turbo                        |
| `pnpm site:build`   | Build the GitHub Pages site into `_site/`          |
| `pnpm site:preview` | Preview the site locally with live reload          |

Tooling: pnpm workspaces with a version catalog, Turborepo, Vite+, TypeScript.

Each app's `vite.config.ts` is one call to `createExtensionConfig()` from `@repo/extension-kit/vite`; the manifest is `src/manifest.json` merged with `package.json` name/description/version.

## Privacy pages (GitHub Pages)

`pnpm site:build` builds `_site/` from the root `site/` hub template plus every `apps/<app>/privacy-policy.html` (or `privacy.html`). The Pages workflow deploys it on pushes to `master`.

To iterate on design locally before pushing, run `pnpm site:preview` and open `http://127.0.0.1:4173` (override with `PORT=4000 pnpm site:preview`). It rebuilds and reloads automatically when `site/`, `scripts/site/`, or an app's privacy page changes.

- Hub: `https://tigawanna.github.io/chrome-extensions/`
- Per extension: `https://tigawanna.github.io/chrome-extensions/apps/<app>/privacy.html`

To add a new extension, drop its privacy page at `apps/<app>/privacy-policy.html`; the hub card and nested page are picked up automatically. Optional hub copy overrides live in `site/extensions.json` (falls back to the package description). Use the nested URL in the Chrome Web Store listing. The hub also bundles `@tigawanna/credit` for the footer badge.
