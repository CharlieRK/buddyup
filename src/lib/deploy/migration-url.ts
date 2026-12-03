export type DeployEnv = { readonly [key: string]: string | undefined };

// The Prisma CLI (migrate, generate) reads this URL; the app itself connects with DATABASE_URL
// through the adapter in lib/db.ts. On Vercel DATABASE_URL is Neon's pooled host, which can't run
// migrations, so DIRECT_DATABASE_URL wins when it is set. Undefined is fine: `prisma generate`
// (run on install) doesn't connect. See #3.
export function migrationDatabaseUrl(env: DeployEnv): string | undefined {
  return env.DIRECT_DATABASE_URL || env.DATABASE_URL || undefined;
}
