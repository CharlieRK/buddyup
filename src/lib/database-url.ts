export type DatabaseTarget = { host: string; port: string; name: string };

// Neon gives every branch two hosts for the same database: the pooled `ep-x-pooler.…` and the
// direct `ep-x.…`. Normalising to the direct host lets the guards see them as one database.
function directHost(host: string): string {
  return host.replace(/^([^.]+)-pooler\./, "$1.");
}

// Host, port and database name of a Postgres URL; credentials and options are ignored. Null for
// anything else, so callers can refuse it without echoing the value.
export function parseDatabaseUrl(value: string | undefined): DatabaseTarget | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") return null;
    return {
      host: directHost(url.hostname.replace(/^\[|\]$/g, "").toLowerCase()),
      port: url.port || "5432",
      name: decodeURIComponent(url.pathname.replace(/^\//, "")),
    };
  } catch {
    return null;
  }
}

export function isSameDatabase(a: DatabaseTarget, b: DatabaseTarget): boolean {
  return a.host === b.host && a.port === b.port && a.name === b.name;
}
