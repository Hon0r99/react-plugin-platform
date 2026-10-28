/**
 * Server-only runtime state of plugins (ROADMAP E3/E4/E5): which plugins
 * are enabled for whom, their stored settings, and whether the registry
 * fits together. Pulls in @repo/db, so never import it from client code
 * (manifests, pages, widgets).
 */
export * from "./installations";
export * from "./settings";
export * from "./graph";
