# Agent guide

## Repo shape

- `apps/*` are loadable Chrome extensions (Manifest V3). Each app owns its manifest, entry points (background, content, popup, devtools) and app-specific UI.
- `packages/*` is shared code. Extensions consume it straight from TypeScript source through the pnpm workspace; there is no package build step.
  - `@repo/ui` - shadcn/ui components, `ThemeProvider`, theme cycle.
  - `@repo/libs` - framework-free helpers: request types, JWT/URL/status/format utilities, chrome.storage wrappers, shared hooks.
  - `@repo/db` - Dexie settings plus the TanStack DB collections and request store used by the request-inspecting extensions.
  - `@repo/extension-kit` - the Vite config factory every extension's `vite.config.ts` uses.
  - `@repo/typescript-config` - base tsconfigs.
- Never copy shared code between apps. If two extensions need it, move it into a package.

## Commands

- `pnpm install` from the repo root.
- `pnpm build` / `pnpm dev` - turbo across every app.
- `pnpm check-types`, `pnpm lint`, `pnpm format`, `pnpm quality`.
- `pnpm --filter <app> build` for one extension.
- Loading an extension: `chrome://extensions` -> Developer mode -> Load unpacked -> `apps/<app>/dist`.

## Always

- One named object parameter for functions and components. Positional args only to match a required third-party signature.
- One ternary for a yes/no choice. More than three outcomes, or any nested ternary, uses `if` / `else if` or `switch`.
- Group related files in a named folder. Do not keep adding loose files to `utils/`, `hooks/`, `lib/`, or `modules/`.
- Aim for files under ~150 lines, with 200 as the ceiling, when you write new code or when the task is an explicit refactor. Then split by responsibility into a named folder (`app.tsx`, `list.tsx`, `schema.ts`, `helpers.ts`, `*.test.ts`) instead of growing one file or adding loose siblings. The ceiling does not apply when porting, migrating, or adding comments to existing code: keep the existing file shape and don't split as a side task.
- No `any` and no casts that hide type errors. `catch` and `onError` use `unknown`.
- `import type` for type-only imports.
- Shared package imports use `@repo/*`; app-local imports use `@/*`.
- Keep `manifest.json` permissions minimal. A new `chrome.*` API usually means a new permission - name it in the PR/commit that adds it.
- Shared UI classes are scanned through the `@source` lines in each app's `src/styles/globals.css`. If you add a new package with Tailwind classes, add its `@source` too.
- Do not edit `dist/` or `dist.zip`; they are build output.
