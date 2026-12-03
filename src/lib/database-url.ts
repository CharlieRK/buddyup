export type DatabaseTarget = { host: string; port: string; name: string };

export function parseDatabaseUrl(value: string | undefined): DatabaseTarget | null {
  void value;
  throw new Error("Not implemented");
}

export function isSameDatabase(a: DatabaseTarget, b: DatabaseTarget): boolean {
  void a;
  void b;
  throw new Error("Not implemented");
}
