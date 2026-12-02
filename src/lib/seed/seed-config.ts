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

// The demo accounts share one known password, so they must never exist in production.
export function assertSeedAllowed(env: SeedEnv): void {
  if (env.VERCEL_ENV === "production") {
    throw new Error("Refusing to seed the production database: seed data is for development and previews only.");
  }
}
