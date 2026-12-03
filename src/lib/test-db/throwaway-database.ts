import { execSync } from "node:child_process";

// Accepts process.env as is; only these two keys are read.
export type DatabaseEnv = { readonly [key: string]: string | undefined };

// The real-database suites run `prisma migrate deploy` and then delete every row, so they refuse
// anything that isn't clearly a throwaway test database (review on #36 and #43). The messages
// never include the URL: it carries the host, the user and often the password.
function refuse(reason: string): never {
  throw new Error(`Refusing to use TEST_DATABASE_URL: ${reason}`);
}

type Target = { host: string; port: string; name: string };

function parse(value: string): Target | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") return null;
    return {
      host: url.hostname.toLowerCase(),
      port: url.port || "5432",
      name: decodeURIComponent(url.pathname.replace(/^\//, "")),
    };
  } catch {
    return null;
  }
}

export function assertThrowawayDatabase(env: DatabaseEnv): string {
  const value = env.TEST_DATABASE_URL?.trim();
  if (!value) refuse("TEST_DATABASE_URL is not set.");

  const target = parse(value);
  if (!target) refuse("it is not a Postgres URL.");

  // Same server and database counts as the same, whatever the credentials or options.
  const main = env.DATABASE_URL ? parse(env.DATABASE_URL.trim()) : null;
  if (main && main.host === target.host && main.port === target.port && main.name === target.name) {
    refuse("it points at the same database as DATABASE_URL.");
  }

  if (!/test/i.test(target.name)) {
    refuse('the database name must contain "test", so it is clearly a throwaway database.');
  }
  return value;
}

export function migrateThrowawayDatabase(url: string, run: typeof execSync = execSync): void {
  try {
    run("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
  } catch {
    // Prisma's message (P1000/P1001) names the host and the user; keep it out of CI logs.
    throw new Error(
      "Couldn't apply the migrations to the test database. Run `npx prisma migrate deploy` against it by hand to see why.",
    );
  }
}
