import { parseDatabaseUrl } from "@/lib/database-url";

export type SeedEnv = Record<string, string | undefined>;

const MIN_PASSWORD_LENGTH = 8;

// One password for every seed account. It comes from the environment only, so it is never in the
// repository. SEED_PASSWORD wins; E2E_PASSWORD is the fallback so the Playwright specs and the seed
// share one value without keeping two variables in sync.
export function resolveSeedPassword(env: SeedEnv): string {
  const password = env.SEED_PASSWORD || env.E2E_PASSWORD;
  if (!password) {
    throw new Error("Set SEED_PASSWORD (or E2E_PASSWORD) in .env before seeding. The seed never invents a password.");
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    // Never include the value itself in the message.
    throw new Error(`The seed password must be at least ${MIN_PASSWORD_LENGTH} characters, like sign-up.`);
  }
  return password;
}

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);
// A whole word, so "latest" or "devices" don't count as a development database.
const DEV_DATABASE_NAME = /(^|[_-])(dev|preview|local|test)([_-]|$)/i;

// The seed creates an ADMIN and demo accounts that share one known password, so it must only touch
// a database that is clearly not production. VERCEL_ENV alone isn't enough (it is unset locally),
// and every Neon branch is called "neondb" by default, so a remote database needs a name that says
// dev/preview/local/test or an explicit SEED_DATABASE=<host>/<database> opt-in. Messages never
// include the URL or host.
export function assertSeedAllowed(env: SeedEnv): void {
  if (env.VERCEL_ENV === "production" || env.NODE_ENV === "production") {
    throw new Error("Refusing to seed the production database: seed data is for development and previews only.");
  }
  const target = parseDatabaseUrl(env.DATABASE_URL);
  if (!target) {
    throw new Error("Set DATABASE_URL to a Postgres URL before seeding.");
  }
  if (LOOPBACK_HOSTS.has(target.host) || DEV_DATABASE_NAME.test(target.name)) return;
  // parseDatabaseUrl maps Neon's -pooler host to the direct one, so one value matches both URLs.
  if (env.SEED_DATABASE === `${target.host}/${target.name}`) return;
  throw new Error(
    "Refusing to seed a remote database whose name doesn't say dev, preview, local or test. " +
      "If it really is a development database, set SEED_DATABASE to its <host>/<database> (without -pooler).",
  );
}
