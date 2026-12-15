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
  picker/                       @repo/picker - element picker (selectors, multi-select); embeddable in webviews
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

| Command            | What it does                                       |
| ------------------ | -------------------------------------------------- |
| `pnpm build`       | Build every extension (`turbo run build`)          |
| `pnpm dev`         | Run every extension's Vite dev server              |
| `pnpm check-types` | `tsc --noEmit` in every app and package            |
| `pnpm lint`        | `vp lint --deny-warnings` + package boundary check |
| `pnpm format`      | `vp fmt`                                           |
| `pnpm quality`     | lint + format through turbo                        |

Tooling: pnpm workspaces with a version catalog, Turborepo, Vite+, TypeScript.

Each app's `vite.config.ts` is one call to `createExtensionConfig()` from `@repo/extension-kit/vite`; the manifest is `src/manifest.json` merged with `package.json` name/description/version.
