import js from "@eslint/js";
import globals from "globals";
import userscripts from "eslint-plugin-userscripts";

export default [
  js.configs.recommended,
  {
    // The userscripts themselves: classic scripts running in the page.
    files: ["*.js"],
    plugins: { userscripts },
    languageOptions: {
      sourceType: "script",
      globals: { ...globals.browser, ...globals.greasemonkey },
    },
    rules: {
      ...userscripts.configs.recommended.rules,
      // The filename is part of the auto-update URL, so it can't be changed.
      "userscripts/filename-user": "off",
      // Purely cosmetic.
      "userscripts/align-attributes": "off",
      // Ignoring an error is done on purpose where a failure is harmless.
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-unused-vars": ["error", { caughtErrors: "none" }],
    },
  },
  {
    files: ["**/*.mjs"],
    languageOptions: { globals: globals.node },
  },
];
