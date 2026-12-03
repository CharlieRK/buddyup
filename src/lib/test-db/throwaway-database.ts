import { execSync } from "node:child_process";

export type DatabaseEnv = { TEST_DATABASE_URL?: string; DATABASE_URL?: string };

export function assertThrowawayDatabase(env: DatabaseEnv): string {
  void env;
  throw new Error("not implemented");
}

export function migrateThrowawayDatabase(url: string, run: typeof execSync = execSync): void {
  void url;
  void run;
  throw new Error("not implemented");
}
