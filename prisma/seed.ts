// Seeds demo and E2E data (#20). Run with `npm run db:seed` (dev and preview databases only).
// Reads DATABASE_URL and SEED_PASSWORD (or E2E_PASSWORD) from .env; the password never appears in
// the repository or in this script's output.
import "dotenv/config";
import { db } from "@/lib/db";
import { assertSeedAllowed, resolveSeedPassword } from "@/lib/seed/seed-config";
import { buildSeedData } from "@/lib/seed/seed-data";
import { hashSeedPassword, seedDatabase } from "@/lib/seed/seed-database";

async function main(): Promise<void> {
  assertSeedAllowed(process.env);
  const password = resolveSeedPassword(process.env);
  const summary = await seedDatabase(db, buildSeedData(new Date()), await hashSeedPassword(password));
  console.log(
    `Seeded ${summary.users} users, ${summary.activities} activities, ${summary.joinRequests} join requests, ` +
      `${summary.messages} messages and ${summary.reports} reports.`,
  );
  console.log("Log in as admin@northeastern.edu or student@northeastern.edu with the seed password.");
}

main()
  .catch((error: unknown) => {
    // Only the message: never the environment or the password.
    console.error(`Seeding failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
