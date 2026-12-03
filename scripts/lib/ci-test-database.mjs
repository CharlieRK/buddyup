// Checks behind scripts/ci-test-database.mjs (the CI guard for the real-database integration tests).
// Pure functions: no I/O, no database connection. Messages never contain the connection string.

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const DEFAULT_PORT = "5432";

function parsePostgresUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return { error: "TEST_DATABASE_URL is not a valid connection URL." };
  }
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    return { error: "TEST_DATABASE_URL must be a postgresql:// URL." };
  }
  return { url };
}

function databaseName(url) {
  const segments = url.pathname.split("/").filter(Boolean);
  return segments.length === 1 ? decodeURIComponent(segments[0]) : null;
}

// Host, port and database name; credentials are ignored, because two users of one database are still
// one database.
function identity(url) {
  return `${url.hostname.toLowerCase()}:${url.port || DEFAULT_PORT}/${databaseName(url)}`;
}

export function checkTestDatabaseUrl(env) {
  const raw = (env.TEST_DATABASE_URL ?? "").trim();
  if (raw === "") return { ok: false, reason: "TEST_DATABASE_URL is not set." };

  const parsed = parsePostgresUrl(raw);
  if (parsed.error) return { ok: false, reason: parsed.error };
  const { url } = parsed;

  // pg reads host, hostaddr and other overrides from query parameters, which would make the host check
  // below meaningless. The CI database needs none.
  if (url.search !== "") {
    return { ok: false, reason: "TEST_DATABASE_URL must not have query parameters (they can override the host)." };
  }

  const host = url.hostname.toLowerCase();
  if (host.endsWith(".neon.tech")) {
    return {
      ok: false,
      reason: "TEST_DATABASE_URL points at a Neon host. CI tests use only the local service database.",
    };
  }
  if (!LOCAL_HOSTS.has(host)) {
    return { ok: false, reason: "TEST_DATABASE_URL must point at the job's service container on localhost." };
  }

  const database = databaseName(url);
  if (!database) return { ok: false, reason: "TEST_DATABASE_URL must name exactly one database name." };
  if (!/test/i.test(database)) {
    return { ok: false, reason: 'The database name in TEST_DATABASE_URL must contain "test".' };
  }

  const appUrl = (env.DATABASE_URL ?? "").trim();
  if (appUrl !== "") {
    const app = parsePostgresUrl(appUrl);
    if (appUrl === raw || (app.url && identity(app.url) === identity(url))) {
      return { ok: false, reason: "TEST_DATABASE_URL is the same database as DATABASE_URL." };
    }
  }

  // The Prisma CLI prefers DIRECT_DATABASE_URL for migrations (#3), so `prisma migrate deploy` in this job
  // would go wherever it points. It must be empty or the test database itself.
  const directUrl = (env.DIRECT_DATABASE_URL ?? "").trim();
  if (directUrl !== "") {
    const direct = parsePostgresUrl(directUrl);
    if (!direct.url || identity(direct.url) !== identity(url)) {
      return {
        ok: false,
        reason:
          "DIRECT_DATABASE_URL is set to another database; leave it empty in the test job or point it at the test database.",
      };
    }
  }

  return { ok: true, host, database };
}

const COUNT_FIELDS = ["numTotalTests", "numPassedTests", "numFailedTests", "numPendingTests", "numTodoTests"];

export function summarizeVitestReport(report) {
  if (typeof report !== "object" || report === null) {
    return { ok: false, message: "The Vitest report is not a JSON object." };
  }
  for (const field of COUNT_FIELDS) {
    if (!Number.isInteger(report[field])) {
      return { ok: false, message: `The Vitest report has no numeric ${field}.` };
    }
  }
  const { numTotalTests: total, numPassedTests: passed, numFailedTests: failed } = report;
  const skipped = report.numPendingTests + report.numTodoTests;

  if (total === 0 || passed === 0) {
    return { ok: false, message: "No real-database tests ran. This is not a passing database run." };
  }
  if (failed > 0) return { ok: false, message: `${failed} failed, ${passed} passed, ${skipped} skipped.` };
  if (skipped > 0) {
    return {
      ok: false,
      message: `${skipped} skipped, ${passed} passed. A skipped real-database test means the database was not used.`,
    };
  }
  return { ok: true, message: `${passed} real-database tests passed, none skipped.` };
}
