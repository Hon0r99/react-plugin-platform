/**
 * This plugin's manifest id. Also the URL segment of its tRPC endpoint
 * (`pluginTrpcUrl(PLUGIN_ID)`), so both sides read it from here.
 */
export const PLUGIN_ID = "profile";

/** The slot other plugins fill with cards on /profile (ADR-005). */
export const PROFILE_SECTIONS_SLOT = `${PLUGIN_ID}.sections`;
