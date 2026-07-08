#!/usr/bin/env node
/**
 * Catches the drift described in ROADMAP.md P11: a plugin registered in
 * registry.ts with a server router, but with a missing or mistyped
 * apps/web/src/app/api/trpc/<id>/[...trpc]/route.ts. That combination
 * produces no build error today -- only a runtime 404 the first time
 * someone calls the plugin's tRPC client.
 *
 * Deliberately a static text scan, not a module import: manifest.ts pulls
 * in React components and router.ts pulls in @repo/db, neither of which
 * should have to execute just to answer "does this folder exist and does
 * this string match that string" (same reasoning as sync-permissions.ts).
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

function fail(problems) {
  console.error(`check-api-routes: ${problems.length} problem(s) found:\n`);
  for (const p of problems) console.error(`  ✗ ${p}`);
  process.exit(1);
}

function main() {
  const problems = [];
  const registrySrc = fs.readFileSync(REGISTRY_FILE, "utf8");

  // localName -> "plugin-xyz" package dir name
  const importMap = new Map();
  for (const m of registrySrc.matchAll(
    /import\s*\{\s*(\w+)\s*\}\s*from\s*["']@repo\/(plugin-[\w-]+)["']/g
  )) {
    importMap.set(m[1], m[2]);
  }

  const arrayMatch = registrySrc.match(/plugins\s*:\s*PluginManifest\[\]\s*=\s*\[([^\]]*)\]/);
  if (!arrayMatch) {
    fail(["couldn't find `plugins: PluginManifest[] = [...]` in registry.ts -- script needs updating"]);
    return;
  }
  const registeredNames = arrayMatch[1]
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);

  const expectedIds = new Set(); // plugin ids that should have an API route dir

  for (const localName of registeredNames) {
    const pkgDir = importMap.get(localName);
    if (!pkgDir) {
      problems.push(`"${localName}" is in the plugins[] array but has no matching import in registry.ts`);
      continue;
    }

    const pkgJsonPath = path.join(PACKAGES_DIR, pkgDir, "package.json");
    const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
    const hasRouter = Boolean(pkgJson.exports && pkgJson.exports["./router"]);
    if (!hasRouter) continue; // no server logic, no API route expected

    const manifestPath = path.join(PACKAGES_DIR, pkgDir, "src", "manifest.ts");
    const manifestSrc = fs.readFileSync(manifestPath, "utf8");
    // The manifest's own `id` field is always declared before `routes:` --
    // routes/widgets arrays also contain unrelated `id: "..."` entries.
    const beforeRoutes = manifestSrc.split(/routes\s*:/)[0];
    const idMatch = beforeRoutes.match(/id\s*:\s*["'`]([\w-]+)["'`]/);
    if (!idMatch) {
      problems.push(`${pkgDir}/src/manifest.ts: couldn't find the plugin's \`id\` field`);
      continue;
    }
    const pluginId = idMatch[1];
    expectedIds.add(pluginId);

    const routeFile = path.join(API_TRPC_DIR, pluginId, "[...trpc]", "route.ts");
    if (!fs.existsSync(routeFile)) {
      problems.push(
        `${pkgDir} (id="${pluginId}") exports a router but has no ` +
          `apps/web/src/app/api/trpc/${pluginId}/[...trpc]/route.ts`
      );
      continue;
    }

    const routeSrc = fs.readFileSync(routeFile, "utf8");
    const endpointMatch = routeSrc.match(/endpoint\s*:\s*["'`]([^"'`]+)["'`]/);
    const expectedEndpoint = `/api/trpc/${pluginId}`;
    if (!endpointMatch || endpointMatch[1] !== expectedEndpoint) {
      problems.push(
        `apps/web/src/app/api/trpc/${pluginId}/[...trpc]/route.ts: endpoint is ` +
          `"${endpointMatch ? endpointMatch[1] : "<missing>"}", expected "${expectedEndpoint}"`
      );
    }

    // Cross-check the client-side httpBatchLink url(s) against the same id.
    for (const file of walk(path.join(PACKAGES_DIR, pkgDir, "src"))) {
      const src = fs.readFileSync(file, "utf8");
      for (const m of src.matchAll(/url\s*:\s*["'`](\/api\/trpc\/[\w-]+)["'`]/g)) {
        if (m[1] !== expectedEndpoint) {
          problems.push(
            `${path.relative(ROOT, file)}: httpBatchLink url is "${m[1]}", expected "${expectedEndpoint}"`
          );
        }
      }
    }
  }

  // Reverse direction: an API route folder that doesn't belong to any
  // registered, router-exporting plugin (stale after a rename/removal).
  for (const dirName of fs.readdirSync(API_TRPC_DIR)) {
    if (!expectedIds.has(dirName)) {
      problems.push(
        `apps/web/src/app/api/trpc/${dirName} exists but no registered plugin expects it ` +
          `(renamed or removed plugin id?)`
      );
    }
  }

  if (problems.length > 0) {
    fail(problems);
    return;
  }
  console.log(`check-api-routes: OK -- ${expectedIds.size} plugin API route(s) match the registry.`);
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
