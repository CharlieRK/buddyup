import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// The ONLY place that creates a Prisma client (AGENTS.md §2.1). Import `db` from here.

const MISSING_URL_MESSAGE =
  "DATABASE_URL is not set. Copy .env.example to .env and add your database connection string.";

export function createPrismaClient(connectionString: string | undefined): PrismaClient {
  // Without a URL, pg would silently fall back to PG* env vars or localhost; refuse instead.
  if (!connectionString) {
    throw new Error(MISSING_URL_MESSAGE);
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

// Importing this module must never throw: `next build` and unit tests load files that import
// `db` without a database. The error surfaces on first use instead, so callers fail closed.
function createFailClosedClient(): PrismaClient {
  return new Proxy({} as PrismaClient, {
    get() {
      throw new Error(MISSING_URL_MESSAGE);
    },
  });
}

// Next.js hot reload re-evaluates modules in development; reuse one client so each reload
// doesn't open a new connection pool.
const globalForPrisma = globalThis as unknown as { buddyupPrisma?: PrismaClient };

function createDefaultClient(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) return createFailClosedClient();

  const client = globalForPrisma.buddyupPrisma ?? createPrismaClient(url);
  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.buddyupPrisma = client;
  }
  return client;
}

export const db: PrismaClient = createDefaultClient();
