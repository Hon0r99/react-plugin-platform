import { plugins } from "./registry";

export function resolveRoute(pathname: string) {
  for (const p of plugins) {
    const r = p.routes.find(x => x.path === pathname);
    if (r) return r;
  }
  return null;
}