# Testing strategy (TDD)

Split out of `AGENTS.md` section 4 (#21) and imported by `CLAUDE.md`. The subsections keep their
`AGENTS.md` numbers, so references such as "AGENTS.md §4.1" in hooks and skills still point here.

## 4.1 The loop (required for every feature and bug fix)

1. **Red**: write tests that encode the issue's acceptance criteria. Run them and confirm they fail.
   **Then actually run `git add` + `git commit`** with
   `test(<scope>): add failing tests for <feature> (#<issue>)` before writing implementation code.
   Running tests red without committing doesn't count: graders check the git history.
2. **Green**: write the minimum code to pass. Commit: `feat(<scope>): <summary> (#<issue>)`.
3. **Refactor** with tests still green. Commit: `refactor(<scope>): ...` if needed.

Never weaken or delete a test to make it pass. If a test is wrong, explain why before changing it.

## 4.2 What to test where

| Level | Tool | What | Location |
|---|---|---|---|
| Unit | Vitest | Zod schemas, services, utilities | `src/**/*.test.ts` |
| Component | Vitest + Testing Library (jsdom) | Form validation messages, button states, rendering by role | `src/components/**/*.test.tsx` |
| Integration | Vitest (Node env) | Route handlers end-to-end through the service, with `@/lib/db` mocked. Routes that read JSON also test the size cap (400, never 413) and the Content-Type check | `src/app/api/**/*.test.ts` (body limits in `*.hardening-body.test.ts`) with `// @vitest-environment node` at the top |
| Real database | Vitest (`integration` project) | Prisma stores, migrations and seed against a throwaway Postgres; skipped unless `TEST_DATABASE_URL` is set | `src/**/*.integration.test.ts`, run with `npm run test:integration` |
| E2E | Playwright | Happy path of every P0 user story, desktop and mobile web | `e2e/*.spec.ts` |
| Mobile app (stretch) | `jest-expo` + React Native Testing Library | Screens and API client of the Expo app | `mobile/**/*.test.tsx` |

Rules:
- **Name tests after acceptance criteria** so coverage is traceable:
  `it("rejects a start time in the past (US-04 AC3)")`.
- Query the DOM the way users do: `getByRole`, `getByLabelText`. No `getByTestId` unless there's no accessible option.
- Use `@testing-library/user-event` for interactions, not `fireEvent`.
- Mock `@/lib/db` with `vi.mock` in unit and route tests. Only `*.integration.test.ts` files touch a
  real database, and only the throwaway one in `TEST_DATABASE_URL`: `assertThrowawayDatabase()` refuses
  a URL that isn't a `test` database or that matches `DATABASE_URL`.
- Test route handlers by importing the exported `POST`/`GET` and calling them with a `Request`.
- Coverage goal: **≥ 80% lines in `src/lib/`**, and every acceptance criterion has at least one test.

Commands: `npm test` (unit + integration), `npm run test:watch`, `npm run test:e2e`.
