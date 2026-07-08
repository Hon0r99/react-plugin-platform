"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { hasPermissions } from "@repo/core-rbac";
import { plugins } from "@/core/plugins/registry";
import { resolveRoute } from "@/core/plugins/resolve";

export function SidebarNav() {
  const { data } = useSession();
  const granted = data?.permissions ?? [];

  const nav = plugins
    .flatMap(p => p.nav)
    .filter(item => {
      const resolved = resolveRoute(item.href);
      return hasPermissions(granted, resolved?.route.requiredPermissions);
    })
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  return (
    <nav style={{ display: "grid", gap: 8 }}>
      <Link href="/">Dashboard</Link>
      {nav.map(item => (
        <Link key={item.href} href={item.href}>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}