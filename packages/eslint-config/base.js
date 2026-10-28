import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

/**
 * Shared ESLint config for non-React packages (auth, db, trpc, ...).
 * Uses the same typescript-eslint "recommended" rules that apps/web gets
 * through eslint-config-next/typescript, so a rule that fails in the host
 * also fails in a package.
 */
export default defineConfig([
  globalIgnores(["dist/**", "coverage/**", ".turbo/**"]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.node },
    },
    rules: {
      // `interface Session extends SessionUser {}` is how module
      // augmentation (next-auth types) reuses an existing type; allow that
      // one shape while still flagging genuinely empty interfaces.
      "@typescript-eslint/no-empty-object-type": [
        "error",
        { allowInterfaces: "with-single-extends" },
      ],
    },
  },
]);
