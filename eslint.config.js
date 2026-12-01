import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "vendor", "node_modules"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.worker, ...globals.node } },
  },
  {
    // Legacy code ported from the original project; replaced in Phases 2–4. New code gets the full rules.
    files: ["src/legacy/recognizer.js", "src/legacy/render.js", "src/app/legacyController.js"],
    linterOptions: { reportUnusedDisableDirectives: "off" },
    rules: {
      "@typescript-eslint/no-unused-vars": "off",
      "no-empty": "off",
      "no-useless-assignment": "off",
    },
  },
);
