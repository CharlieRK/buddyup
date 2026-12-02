export type ApiRoute = { path: string; methods: string[]; source: string };

export function listApiRoutes(dir: string, basePath = "/api/v1"): ApiRoute[] {
  void dir;
  void basePath;
  return [];
}
