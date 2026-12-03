export type DeployEnv = { readonly [key: string]: string | undefined };

export function migrationDatabaseUrl(env: DeployEnv): string | undefined {
  void env;
  throw new Error("Not implemented");
}
