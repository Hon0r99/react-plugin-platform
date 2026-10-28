/**
 * Server-only runtime state of plugins (ROADMAP E3/E4): which plugins are
 * enabled for whom, and their stored settings. Pulls in @repo/db, so never
 * import it from client code (manifests, pages, widgets).
 */
export * from "./installations";
export * from "./settings";
