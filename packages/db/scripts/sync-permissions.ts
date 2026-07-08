/**
 * Scans every packages/plugin-<name>/src file for permission keys — both
 * `withPermission("key")` calls (server-only, router.ts) and
 * `requiredPermissions: [...]` / `permissions: [...]` array literals
 * (client-safe, manifest.ts) — and upserts a `Permission` row for each.
 *
 * This is a static text scan, not a TS/module import: manifest.ts files
 * transitively pull in React components, and router.ts files pull in
 * `@repo/db`, neither of which we want to execute just to read a list of
 * strings. Role *assignment* stays manual (see docs/PLUGINS.md step 5) —
 * this only makes sure the Permission row exists so it's assignable.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "../src/client";

const PACKAGES_DIR = join(__dirname, "..", "..", "..", "packages");

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === "node_modules" || entry === "dist") continue;
      walk(full, out);
    } else if (/\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

function extractQuoted(text: string): string[] {
  return [...text.matchAll(/["'`]([\w.-]+)["'`]/g)].map(m => m[1]!);
}

function findPermissionKeys(source: string): string[] {
  const keys: string[] = [];
  for (const m of source.matchAll(/withPermission\(\s*["'`]([\w.-]+)["'`]/g)) {
    keys.push(m[1]!);
  }
  for (const m of source.matchAll(/(?:requiredPermissions|permissions)\s*:\s*\[([^\]]*)\]/g)) {
    keys.push(...extractQuoted(m[1]!));
  }
  return keys;
}

async function main() {
  const pluginDirs = readdirSync(PACKAGES_DIR).filter(d => d.startsWith("plugin-"));
  const found = new Map<string, Set<string>>(); // key -> plugin ids that reference it

  for (const dir of pluginDirs) {
    const pluginId = dir.replace(/^plugin-/, "");
    let files: string[];
    try {
      files = walk(join(PACKAGES_DIR, dir, "src"));
    } catch {
      continue;
    }
    for (const file of files) {
      for (const key of findPermissionKeys(readFileSync(file, "utf8"))) {
        if (!found.has(key)) found.set(key, new Set());
        found.get(key)!.add(pluginId);
      }
    }
  }

  console.log(
    `Found ${found.size} permission key(s) across ${pluginDirs.length} plugin package(s).\n`
  );

  const existing = await prisma.permission.findMany({ select: { key: true } });
  const existingKeys = new Set(existing.map(p => p.key));

  let created = 0;
  for (const [key, plugins] of [...found.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const isNew = !existingKeys.has(key);
    const sources = [...plugins].sort().join(", ");
    await prisma.permission.upsert({
      where: { key },
      update: {},
      create: { key, description: `Auto-detected in ${sources}` },
    });
    console.log(`${isNew ? "+ created" : "  exists "} ${key}  (${sources})`);
    if (isNew) created++;
  }

  const orphaned = existing.filter(p => !found.has(p.key));
  if (orphaned.length > 0) {
    console.log(
      `\n${orphaned.length} permission(s) in the DB weren't found in any plugin source ` +
        `(not deleted, just flagged — could be stale, or used somewhere this scan doesn't look):`
    );
    for (const p of orphaned) console.log(`  ? ${p.key}`);
  }

  console.log(
    `\nDone. ${created} new permission(s) created. Assigning them to roles is still manual — ` +
      `use the Admin panel's Roles tab.`
  );
}

main()
  .catch(e => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
