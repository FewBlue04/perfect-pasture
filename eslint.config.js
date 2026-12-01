import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "node_modules"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // The app runs in the browser (and the solver in a Web Worker).
  { files: ["src/**"], languageOptions: { globals: { ...globals.browser, ...globals.worker } } },
  // Tests and tooling run in Node.
  { files: ["tests/**", "*.config.{js,ts}"], languageOptions: { globals: globals.node } },
);
