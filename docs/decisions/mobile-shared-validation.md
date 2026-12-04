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

**Relative import (option 2).** The schema files use the web app's `@/` alias for their own
imports, so the app maps `@/*` → `../src/*` in `mobile/tsconfig.json` (and in Metro's resolver),
and `mobile/metro.config.js` adds `../src` to `watchFolders`. The app's own code therefore uses a
different alias, `~/*` → `./src/*`, which the scaffold already sets up. `zod` is added to
`mobile/package.json` at the same exact version as the root (`4.6.7`). The `@/` mapping and the
Metro config are added when #32 needs its first schema, not in the scaffold.

## Why

- **Workspaces would restructure the root package and lockfile a week before the deadline.**
  The Vercel build (`npm ci` → `vercel-build`), Sijia's CI pipeline (#44) and every open PR depend
  on the current root `package.json` and `package-lock.json`. A workspace switch changes all of
  them at once.
- **Workspaces would hoist dependencies.** Expo SDK 58 pins React Native 0.88 and its own Babel
  and Jest presets. Hoisting them next to Next.js 16 and Vitest risks version clashes. With the
  relative import, the app's dependencies stay in `mobile/node_modules`, isolated from the web app.
- **The schema files are plain TypeScript.** Besides `zod`, `src/lib/validation/*.ts` imports
  only small, framework-free modules through `@/`: `@/lib/constants/categories`,
  `@/lib/auth/password-policy` and `@/lib/validation/text`. None of them imports Next.js, Prisma
  or Node APIs, so Metro can bundle them once `@/` resolves to `../src`.

## Rules that keep this working

- Files in `src/lib/validation/`, and every module they import, may import only `zod` and other
  such framework-free modules under `src/lib/` (no Next.js, Prisma, `server-only` or Node APIs).
  A unit test can enforce this once the mobile app uses the first schema.
- The app's own code never uses `@/`. That alias belongs to the web app's `src/`, so `~/` is
  used for `mobile/src/`.
- `zod` stays on the same exact version in both `package.json` files.
- If the app ever needs more shared code than the validation folder, revisit workspaces after
  the P3 deadline.
