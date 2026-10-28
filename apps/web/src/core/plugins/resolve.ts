import { plugins } from "./registry";
import type { PluginManifest, PluginRoute, RouteParams } from "@repo/plugin-contract";

export type ResolvedRoute = {
  plugin: PluginManifest;
  route: PluginRoute;
  params: RouteParams;
};

/**
 * Matches `routePath` (a manifest's literal or `:segment`-bearing path)
 * against `pathname` segment-by-segment. Returns the extracted params, or
 * `null` if the segment counts differ or a literal segment doesn't match.
 */
function matchPath(routePath: string, pathname: string): RouteParams | null {
  const routeSegments = routePath.split("/").filter(Boolean);
  const pathSegments = pathname.split("/").filter(Boolean);
  if (routeSegments.length !== pathSegments.length) return null;

  const params: RouteParams = {};
  for (let i = 0; i < routeSegments.length; i++) {
    const routeSegment = routeSegments[i]!;
    const pathSegment = pathSegments[i]!;
    if (routeSegment.startsWith(":")) {
      params[routeSegment.slice(1)] = decodeURIComponent(pathSegment);
    } else if (routeSegment !== pathSegment) {
      return null;
    }
  }
  return params;
}

export function resolveRoute(pathname: string): ResolvedRoute | null {
  for (const p of plugins) {
    for (const route of p.routes) {
      const params = matchPath(route.path, pathname);
      if (params) return { plugin: p, route, params };
    }
  }
  return null;
}
