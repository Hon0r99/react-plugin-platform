import {ComponentType} from "react";

export type Permission = string;

export type NavItem = {
  label: string;
  href: `/${string}`;
  order?: number;
};

export type PluginRoute = {
  path: `/${string}`;
  component: ComponentType;
  requiredPermissions?: Permission[];
};

/**
 * Client-safe plugin description: nav items, routes and their components.
 * This is what gets imported by the host's nav/route resolution, which also
 * runs in the browser (e.g. the sidebar) — so it must never pull in
 * server-only code (db clients, tRPC routers, etc).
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
  permissions?: Permission[];
};