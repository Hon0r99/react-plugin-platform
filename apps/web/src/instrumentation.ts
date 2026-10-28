/**
 * Runs once when the Next.js server starts. Checks that the registered
 * plugins fit together -- `dependsOn` versions, slots (ROADMAP E5,
 * ADR-005) -- and refuses to start if they don't, instead of failing later
 * on some page.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { assertPluginGraph } = await import("@repo/core-plugins");
  const { plugins } = await import("@/core/plugins/registry");
  assertPluginGraph(plugins);
}
