#!/usr/bin/env node
/**
 * Guards the plugin tRPC wiring (ROADMAP.md P11, ADR-003). Since ADR-003
 * every plugin router is served by one dynamic route keyed by manifest id,
 * so what's left to drift is small:
 *
 *   1. A registered plugin exports `./router` but has no entry in
 *      apps/web/src/server/routers.ts (runtime 404 on its first call), or
 *      routers.ts lists a plugin that isn't registered / has no router.
 *   2. A routers.ts entry pairs one package's manifest with another
 *      package's router.
 *   3. A plugin hardcodes "/api/trpc/..." instead of
 *      `pluginTrpcUrl(PLUGIN_ID)`.
 *   4. Someone re-adds a static per-plugin folder next to `[plugin]`, which
 *      would shadow the dynamic route for that id.
 *   5. A registered plugin exports `./listeners` but isn't registered with
 *      the event bus in apps/web/src/server/events.ts (its listeners would
 *      silently never run), or an entry there pairs one package's manifest
 *      with another's listeners (ADR-005).
 *
 * Deliberately a static text scan, not a module import: manifest.ts pulls
 * in React components and router.ts pulls in @repo/db, neither of which
 * should have to execute just to compare lists of names (same reasoning as
 * sync-permissions.ts).
 *
 * Exit code is non-zero on any problem, so this can run in CI.
 */
import fs from "node:fs";
import path from "node:path";

const WEB_DIR = path.resolve(import.meta.dirname, "..");
const ROOT = path.resolve(WEB_DIR, "..", "..");
const PACKAGES_DIR = path.join(ROOT, "packages");
const API_TRPC_DIR = path.join(WEB_DIR, "src", "app", "api", "trpc");
const REGISTRY_FILE = path.join(WEB_DIR, "src", "core", "plugins", "registry.ts");
const ROUTERS_FILE = path.join(WEB_DIR, "src", "server", "routers.ts");
const EVENTS_FILE = path.join(WEB_DIR, "src", "server", "events.ts");

/** `import { a, b } from "@repo/plugin-x[/sub]"` -> Map(localName -> "plugin-x[/sub]") */
function importsOf(src) {
  const map = new Map();
  for (const m of src.matchAll(
    /import\s*\{([^}]*)\}\s*from\s*["']@repo\/(plugin-[\w-]+(?:\/[\w-]+)?)["']/g
  )) {
    for (const name of m[1].split(",").map(s => s.trim()).filter(Boolean)) {
      map.set(name, m[2]);
    }
  }
  return map;
}

function hasExport(pkgDir, subpath) {
  const pkgJson = JSON.parse(
    fs.readFileSync(path.join(PACKAGES_DIR, pkgDir, "package.json"), "utf8")
  );
  return Boolean(pkgJson.exports && pkgJson.exports[subpath]);
}

function hasRouterExport(pkgDir) {
  return hasExport(pkgDir, "./router");
}

function main() {
  const problems = [];

  // --- registry.ts: which plugin packages are registered ---
  const registrySrc = fs.readFileSync(REGISTRY_FILE, "utf8");
  const registryImports = importsOf(registrySrc);
  const arrayMatch = registrySrc.match(/plugins\s*:\s*PluginManifest\[\]\s*=\s*\[([^\]]*)\]/);
  if (!arrayMatch) {
    problems.push("couldn't find `plugins: PluginManifest[] = [...]` in registry.ts -- script needs updating");
    return fail(problems);
  }
  const registered = new Set();
  for (const localName of arrayMatch[1].split(",").map(s => s.trim()).filter(Boolean)) {
    const pkgDir = registryImports.get(localName);
    if (!pkgDir) {
      problems.push(`registry.ts: "${localName}" is in plugins[] but has no matching import`);
      continue;
    }
    registered.add(pkgDir);
  }

  // --- routers.ts: which packages have a mounted router ---
  const routersSrc = fs.readFileSync(ROUTERS_FILE, "utf8");
  const routersImports = importsOf(routersSrc);
  // A router built by a factory the package exports
  // (`const adminRouter = createAdminRouter(...)`) counts as coming from
  // that factory's package.
  for (const m of routersSrc.matchAll(/^const\s+(\w+)\s*=\s*(\w+)\(/gm)) {
    const factoryPkg = routersImports.get(m[2]);
    if (factoryPkg) routersImports.set(m[1], factoryPkg);
  }
  const mounted = new Set();
  // Entries are one per line: `  [tasksPlugin, tasksRouter],` (the generator
  // writes them that way too). Anchoring to a whole line skips type
  // annotations like `[PluginManifest, AnyRouter][]`.
  for (const m of routersSrc.matchAll(/^\s*\[\s*(\w+)\s*,\s*(\w+)\s*\],?\s*$/gm)) {
    const [, pluginName, routerName] = m;
    const manifestPkg = routersImports.get(pluginName);
    const routerPkg = routersImports.get(routerName);
    if (!manifestPkg || !routerPkg) {
      problems.push(`server/routers.ts: entry [${pluginName}, ${routerName}] uses a name with no @repo/plugin-* import`);
      continue;
    }
    if (routerPkg !== `${manifestPkg}/router`) {
      problems.push(
        `server/routers.ts: entry [${pluginName}, ${routerName}] pairs @repo/${manifestPkg} ` +
          `with @repo/${routerPkg} -- manifest and router must come from the same package`
      );
      continue;
    }
    mounted.add(manifestPkg);
  }

  for (const pkgDir of registered) {
    if (hasRouterExport(pkgDir) && !mounted.has(pkgDir)) {
      problems.push(`${pkgDir} exports ./router but has no entry in apps/web/src/server/routers.ts`);
    }
  }
  for (const pkgDir of mounted) {
    if (!registered.has(pkgDir)) {
      problems.push(`server/routers.ts mounts ${pkgDir}, which isn't registered in registry.ts`);
    } else if (!hasRouterExport(pkgDir)) {
      problems.push(`server/routers.ts mounts ${pkgDir}, but its package.json has no "./router" export`);
    }
  }

  // --- events.ts: which packages' listeners are on the event bus ---
  const eventsSrc = fs.readFileSync(EVENTS_FILE, "utf8");
  const eventsImports = importsOf(eventsSrc);
  const listening = new Set();
  for (const m of eventsSrc.matchAll(/\{\s*pluginId:\s*(\w+)\.id\s*,\s*listeners:\s*(\w+)\s*\}/g)) {
    const [, pluginName, listenersName] = m;
    const manifestPkg = eventsImports.get(pluginName);
    const listenersPkg = eventsImports.get(listenersName);
    if (!manifestPkg || !listenersPkg) {
      problems.push(`server/events.ts: entry { ${pluginName}, ${listenersName} } uses a name with no @repo/plugin-* import`);
      continue;
    }
    if (listenersPkg !== `${manifestPkg}/listeners`) {
      problems.push(
        `server/events.ts: entry pairs @repo/${manifestPkg} with @repo/${listenersPkg} -- ` +
          `manifest and listeners must come from the same package`
      );
      continue;
    }
    listening.add(manifestPkg);
  }
  for (const pkgDir of registered) {
    if (hasExport(pkgDir, "./listeners") && !listening.has(pkgDir)) {
      problems.push(`${pkgDir} exports ./listeners but isn't registered in apps/web/src/server/events.ts`);
    }
  }
  for (const pkgDir of listening) {
    if (!registered.has(pkgDir)) {
      problems.push(`server/events.ts registers ${pkgDir}, which isn't registered in registry.ts`);
    }
  }

  // --- no hardcoded endpoint URLs in plugin sources ---
  for (const pkgDir of fs.readdirSync(PACKAGES_DIR)) {
    if (!pkgDir.startsWith("plugin-") || pkgDir === "plugin-contract") continue;
    const srcDir = path.join(PACKAGES_DIR, pkgDir, "src");
    if (!fs.existsSync(srcDir)) continue;
    for (const file of walk(srcDir)) {
      if (/["'`]\/api\/trpc\//.test(fs.readFileSync(file, "utf8"))) {
        problems.push(
          `${path.relative(ROOT, file)}: hardcoded "/api/trpc/..." URL -- use pluginTrpcUrl(PLUGIN_ID)`
        );
      }
    }
  }

  // --- only the dynamic route may live under api/trpc ---
  for (const dirName of fs.readdirSync(API_TRPC_DIR)) {
    if (dirName !== "[plugin]") {
      problems.push(
        `apps/web/src/app/api/trpc/${dirName} would shadow the dynamic [plugin] route -- ` +
          `register the router in server/routers.ts instead (ADR-003)`
      );
    }
  }

  if (problems.length > 0) return fail(problems);
  console.log(
    `check-api-routes: OK -- ${mounted.size} plugin router(s) mounted and ` +
      `${listening.size} plugin(s) listening to events, matching the registry.`
  );
}

function fail(problems) {
  console.error(`check-api-routes: ${problems.length} problem(s) found:\n`);
  for (const p of problems) console.error(`  ✗ ${p}`);
  process.exit(1);
}

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (fs.statSync(full).isDirectory()) {
      if (entry === "node_modules" || entry === "dist") continue;
      walk(full, out);
    } else if (/\.tsx?$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

main();
