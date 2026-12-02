export type SeedEnv = Record<string, string | undefined>;

export function resolveSeedPassword(env: SeedEnv): string {
  void env;
  throw new Error("resolveSeedPassword is not implemented yet (#20).");
}

export function assertSeedAllowed(env: SeedEnv): void {
  void env;
  throw new Error("assertSeedAllowed is not implemented yet (#20).");
}
