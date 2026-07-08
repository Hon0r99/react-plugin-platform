import {ComponentType} from "react";

export type Permission = string;

export type NavItem = {
  label: string;
  href: `/${string}`;
  order?: number;
};

/**
 * Params extracted from a route's `:segment` tokens, e.g. a route
 * `path: "/journal/:date"` matched against `/journal/2026-07-04` yields
 * `{ date: "2026-07-04" }`. Always present as a prop (possibly `{}` for a
 * route with no `:segment` tokens) so a component can destructure it
 * without an `undefined` check.
 */
export type RouteParams = Record<string, string>;

export type PluginRoute = {
  /**
   * A literal path (`/tasks`) or a path with `:segment` tokens
   * (`/journal/:date`) matched one-for-one against pathname segments — no
   * wildcards, no optional segments, no regex.
   */
  path: `/${string}`;
  component: ComponentType<{ params: RouteParams }>;
  requiredPermissions?: Permission[];
};

/**
 * A self-contained card a plugin contributes to the host's "/" dashboard.
 * `component` must set up its own data fetching (e.g. its own tRPC
 * provider, like a route's page component would) — the host only mounts it,
 * it never passes props.
 */
export type DashboardWidget = {
  id: string;
  component: ComponentType;
  order?: number;
  requiredPermissions?: Permission[];
};

/**
 * Client-safe plugin description: nav items, routes, widgets, and their
 * components. This is what gets imported by the host's nav/route/dashboard
 * resolution, which also runs in the browser (e.g. the sidebar) — so it
 * must never pull in server-only code (db clients, tRPC routers, etc).
 *
 * A plugin that needs a server (tRPC) router exposes it from a separate
 * subpath (e.g. `@repo/plugin-foo/router`) so the host can import it
 * explicitly in server-only code, instead of attaching it to this manifest.
 */
export type PluginManifest = {
  id: string;
  name: string;
  version: string;
  nav: NavItem[];
  routes: PluginRoute[];
  widgets?: DashboardWidget[];
  permissions?: Permission[];
};