import { execSync } from "node:child_process";
import { isSameDatabase, parseDatabaseUrl } from "@/lib/database-url";

// Accepts process.env as is; only TEST_DATABASE_URL, DATABASE_URL and DIRECT_DATABASE_URL are read.
export type DatabaseEnv = { readonly [key: string]: string | undefined };

// The real-database suites run `prisma migrate deploy` and then delete every row, so they refuse
// anything that isn't clearly a throwaway test database (review on #36 and #43). The messages
// never include the URL: it carries the host, the user and often the password.
function refuse(reason: string): never {
  throw new Error(`Refusing to use TEST_DATABASE_URL: ${reason}`);
}

// "test" as a whole word (buddyup_test, test-ci), so names like "latest" don't pass by accident.
const TEST_NAME = /(^|[_-])test([_-]|$)/i;

export function assertThrowawayDatabase(env: DatabaseEnv): string {
  const value = env.TEST_DATABASE_URL?.trim();
  if (!value) refuse("TEST_DATABASE_URL is not set.");

  const target = parseDatabaseUrl(value);
  if (!target) refuse("it is not a Postgres URL.");

  // Same server and database counts as the same, whatever the credentials, options or Neon pooler.
  // DIRECT_DATABASE_URL is what the Prisma CLI uses for migrations (#3), so it is checked too.
  for (const key of ["DATABASE_URL", "DIRECT_DATABASE_URL"] as const) {
    const other = parseDatabaseUrl(env[key]);
    if (other && isSameDatabase(other, target)) refuse(`it points at the same database as ${key}.`);
  }

  if (!TEST_NAME.test(target.name)) {
    refuse('the database name must contain "test" as a word (e.g. buddyup_test), so it is clearly a throwaway database.');
  }
  return value;
}

export function migrateThrowawayDatabase(url: string, run: typeof execSync = execSync): void {
  try {
    // The Prisma CLI prefers DIRECT_DATABASE_URL (#3) and loads .env, so both must point here.
    run("npx prisma migrate deploy", {
      env: { ...process.env, DATABASE_URL: url, DIRECT_DATABASE_URL: url },
      stdio: "pipe",
    });
  } catch {
    // Prisma's message (P1000/P1001) names the host and the user; keep it out of CI logs.
    throw new Error(
      "Couldn't apply the migrations to the test database. Run `npx prisma migrate deploy` against it by hand to see why.",
    );
  }
}
