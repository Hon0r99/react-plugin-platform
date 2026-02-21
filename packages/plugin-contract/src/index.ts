import React from "react";

export type Permission = string;

export type NavItem = {
  label: string;
  href: `/${string}`;
  order?: number;
};

export type PluginRoute = {
  path: `/${string}`;
  component: React.ComponentType;
  requiredPermissions?: Permission[];
};

export type PluginManifest = {
  id: string;
  name: string;
  version: string;
  nav: NavItem[];
  routes: PluginRoute[];
  permissions?: Permission[];
};