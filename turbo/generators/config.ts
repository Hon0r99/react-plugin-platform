/**
 * `pnpm gen plugin` -- scaffolds a new plugin package and wires it into the
 * host (ROADMAP.md E1). Built on `turbo gen` (Plop under the hood):
 * templates live in ./templates/plugin, helpers like `pascalCase` /
 * `camelCase` / `titleCase` come with Plop.
 *
 * Non-interactive (answers in prompt order):
 *   pnpm gen plugin --args <id> "<Name>" <withRouter> <withWidget> "<permission or empty>"
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { PlopTypes } from "@turbo/gen";

type Answers = {
  id: string;
  name: string;
  withRouter: boolean;
  withWidget: boolean;
  permission: string;
};

const ID_RE = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
// Package dirs that start with "plugin-" but aren't plugins.
// "settings": the host owns /settings (ROADMAP E4).
const RESERVED_IDS = new Set(["contract", "settings"]);

function rootOf(plop: PlopTypes.NodePlopAPI): string {
  // config.ts lives in <root>/turbo/generators
  return path.resolve(plop.getPlopfilePath(), "..", "..");
}

/** Ids already used by an existing plugin (from each plugin's src/id.ts or manifest). */
function existingIds(root: string): Set<string> {
  const ids = new Set<string>();
  const pkgs = path.join(root, "packages");
  for (const dir of fs.readdirSync(pkgs)) {
    if (!dir.startsWith("plugin-")) continue;
    ids.add(dir.slice("plugin-".length));
    for (const file of ["src/id.ts", "src/manifest.ts"]) {
      const full = path.join(pkgs, dir, file);
      if (!fs.existsSync(full)) continue;
      const m = fs.readFileSync(full, "utf8").match(/(?:PLUGIN_ID\s*=|\bid\s*:)\s*["']([\w-]+)["']/);
      if (m) ids.add(m[1]);
    }
  }
  return ids;
}

/** Inserts a dependency into apps/web/package.json right after the last @repo/plugin-* entry. */
function addWebDependency(root: string, pkgName: string): string {
  const file = path.join(root, "apps", "web", "package.json");
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));
  const deps: Record<string, string> = pkg.dependencies ?? {};
  if (deps[pkgName]) return `${pkgName} already in apps/web/package.json`;

  const entries = Object.entries(deps);
  let insertAt = entries.length;
  entries.forEach(([name], i) => {
    if (name.startsWith("@repo/plugin-")) insertAt = i + 1;
  });
  entries.splice(insertAt, 0, [pkgName, "workspace:*"]);
  pkg.dependencies = Object.fromEntries(entries);
  fs.writeFileSync(file, JSON.stringify(pkg, null, 2) + "\n");
  return `added ${pkgName} to apps/web/package.json`;
}

export default function generator(plop: PlopTypes.NodePlopAPI): void {
  const root = rootOf(plop);

  plop.setActionType("add-web-dependency", (answers) => {
    const { id } = answers as Answers;
    return addWebDependency(root, `@repo/plugin-${id}`);
  });

  plop.setActionType("pnpm-install", () => {
    execSync("pnpm install", { cwd: root, stdio: "inherit" });
    return "pnpm install finished";
  });

  plop.setActionType("next-steps", (answers) => {
    const { id, permission } = answers as Answers;
    return [
      "next steps:",
      permission &&
        `  - pnpm --filter @repo/db run sync-permissions, then assign "${permission}" to a role in the Admin panel`,
      "  - pnpm typecheck && pnpm lint && pnpm test && pnpm --filter web run check-api-routes",
      `  - pnpm dev and open /${id}`,
    ]
      .filter(Boolean)
      .join("\n");
  });

  plop.setGenerator("plugin", {
    description: "Scaffold a new plugin package and register it with the host",
    prompts: [
      {
        type: "input",
        name: "id",
        message: "Plugin id (kebab-case; also its URL /<id> and API /api/trpc/<id>):",
        validate: (input: string) => {
          if (!ID_RE.test(input)) return "Use kebab-case: lowercase letters/digits, dashes between words (e.g. reading-list).";
          if (RESERVED_IDS.has(input)) return `"${input}" is reserved.`;
          if (existingIds(root).has(input)) return `A plugin with id "${input}" already exists.`;
          return true;
        },
      },
      {
        type: "input",
        name: "name",
        message: "Display name:",
        default: (answers: Partial<Answers>) => plop.getHelper("titleCase")(answers.id ?? ""),
      },
      {
        type: "confirm",
        name: "withRouter",
        message: "Add a server tRPC router (router.ts + typed client)?",
        default: true,
      },
      {
        type: "confirm",
        name: "withWidget",
        message: "Add a dashboard widget?",
        default: false,
      },
      {
        type: "input",
        name: "permission",
        message: "Permission key gating the page (empty = any signed-in user):",
        default: "",
        validate: (input: string) =>
          input === "" || /^[a-z][\w-]*(\.[\w-]+)+$/.test(input)
            ? true
            : 'Use a namespaced key like "my-plugin.access", or leave empty.',
      },
    ],
    actions: (data) => {
      const a = data as Answers;
      // `turbo gen --args` passes booleans through as strings.
      a.withRouter = String(a.withRouter) === "true";
      a.withWidget = String(a.withWidget) === "true";
      a.permission = (a.permission ?? "").trim();

      const pkgDir = "{{ turbo.paths.root }}/packages/plugin-{{ id }}";
      const tpl = "templates/plugin";
      const actions: PlopTypes.ActionType[] = [
        { type: "add", path: `${pkgDir}/package.json`, templateFile: `${tpl}/package.json.hbs` },
        { type: "add", path: `${pkgDir}/tsconfig.json`, templateFile: `${tpl}/tsconfig.json.hbs` },
        { type: "add", path: `${pkgDir}/eslint.config.mjs`, templateFile: `${tpl}/eslint.config.mjs.hbs` },
        { type: "add", path: `${pkgDir}/README.md`, templateFile: `${tpl}/README.md.hbs` },
        { type: "add", path: `${pkgDir}/src/id.ts`, templateFile: `${tpl}/src/id.ts.hbs` },
        { type: "add", path: `${pkgDir}/src/manifest.ts`, templateFile: `${tpl}/src/manifest.ts.hbs` },
        { type: "add", path: `${pkgDir}/src/{{ pascalCase id }}Page.tsx`, templateFile: `${tpl}/src/Page.tsx.hbs` },
      ];

      if (a.withRouter) {
        actions.push(
          { type: "add", path: `${pkgDir}/src/router.ts`, templateFile: `${tpl}/src/router.ts.hbs` },
          { type: "add", path: `${pkgDir}/src/router.test.ts`, templateFile: `${tpl}/src/router.test.ts.hbs` },
          { type: "add", path: `${pkgDir}/src/client.ts`, templateFile: `${tpl}/src/client.ts.hbs` },
          { type: "add", path: `${pkgDir}/src/{{ pascalCase id }}Provider.tsx`, templateFile: `${tpl}/src/Provider.tsx.hbs` }
        );
      }
      if (a.withWidget) {
        actions.push({
          type: "add",
          path: `${pkgDir}/src/{{ pascalCase id }}Widget.tsx`,
          templateFile: `${tpl}/src/Widget.tsx.hbs`,
        });
      }

      // --- host wiring ---
      const registry = "{{ turbo.paths.root }}/apps/web/src/core/plugins/registry.ts";
      actions.push(
        {
          type: "modify",
          path: registry,
          // after the last plugin import
          pattern: /((?:^import \{ \w+ \} from "@repo\/plugin-[\w-]+";\n)+)/m,
          template: '$1import { {{ camelCase id }}Plugin } from "@repo/plugin-{{ id }}";\n',
        },
        {
          type: "modify",
          path: registry,
          // the closing bracket of `plugins: PluginManifest[] = [ ... ];`
          pattern: /(plugins\s*:\s*PluginManifest\[\]\s*=\s*\[[^\]]*?)\n\];/,
          template: "$1\n  {{ camelCase id }}Plugin,\n];",
        }
      );

      if (a.withRouter) {
        const routers = "{{ turbo.paths.root }}/apps/web/src/server/routers.ts";
        actions.push(
          {
            type: "modify",
            path: routers,
            pattern: /((?:^import \{ \w+ \} from "@repo\/plugin-[\w-]+(?:\/router)?";\n)+)/m,
            template:
              '$1import { {{ camelCase id }}Plugin } from "@repo/plugin-{{ id }}";\n' +
              'import { {{ camelCase id }}Router } from "@repo/plugin-{{ id }}/router";\n',
          },
          {
            type: "modify",
            path: routers,
            // one entry per line -- check-api-routes parses this shape
            pattern: /(const entries[^=]*=\s*\[[^;]*?)\n\];/,
            template: "$1\n  [{{ camelCase id }}Plugin, {{ camelCase id }}Router],\n];",
          }
        );
      }

      actions.push({ type: "add-web-dependency" }, { type: "pnpm-install" }, { type: "next-steps" });

      return actions;
    },
  });
}
