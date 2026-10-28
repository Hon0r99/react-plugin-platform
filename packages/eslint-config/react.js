import { defineConfig } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import base from "./base.js";

/**
 * Shared ESLint config for React packages (plugins, ui). Adds the
 * react-hooks "recommended" rules — the same set apps/web gets through
 * eslint-config-next/core-web-vitals.
 */
export default defineConfig([
  base,
  {
    files: ["**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
    languageOptions: {
      globals: { ...globals.browser },
    },
  },
]);
