# Decision: how the mobile app reuses the Zod schemas (#30)

**Status:** decided 2026-12-04. Applies from the first mobile screen with a form (log in, #32).

## Context

The web app's Zod schemas live in `src/lib/validation/` and are shared by the client and the API
(AGENTS.md §2.2). The Expo app in `mobile/` should validate forms with the same rules, so a sign-in
or join-request message that the app accepts is never rejected by the API, or the other way round.

The options were:

1. **npm workspaces**: turn the repo into a workspace root with `mobile/` and a shared package
   (for example `packages/validation`).
2. **Relative import**: the app imports the existing files directly from `../src/lib/validation/`.
   A TypeScript path alias and Metro's `watchFolders` let it see files outside `mobile/`.

## Decision

**Relative import (option 2).** The app gets a path alias, such as `@shared/validation/*` →
`../src/lib/validation/*`, in `mobile/tsconfig.json`. `mobile/metro.config.js` adds that folder
to `watchFolders`. `zod` is added to `mobile/package.json` at the same exact version as the root
(`4.6.7`). This setup is added when #32 needs its first schema, not in the scaffold.

## Why

- **Workspaces would restructure the root package and lockfile a week before the deadline.**
  The Vercel build (`npm ci` → `vercel-build`), Sijia's CI pipeline (#44) and every open PR depend
  on the current root `package.json` and `package-lock.json`. A workspace switch changes all of
  them at once.
- **Workspaces would hoist dependencies.** Expo SDK 58 pins React Native 0.88 and its own Babel
  and Jest presets. Hoisting them next to Next.js 16 and Vitest risks version clashes. With the
  relative import, the app's dependencies stay in `mobile/node_modules`, isolated from the web app.
- **The schema files are plain TypeScript.** `src/lib/validation/*.ts` imports only `zod`, with no
  Next.js or `@/` imports, so Metro can bundle them unchanged.

## Rules that keep this working

- Files in `src/lib/validation/` must import only `zod` (no `@/…`, Next.js or Node APIs). A unit
  test can enforce this once the mobile app uses the first schema.
- `zod` stays on the same exact version in both `package.json` files.
- If the app ever needs more shared code than the validation folder, revisit workspaces after
  the P3 deadline.
