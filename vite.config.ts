import { defineConfig } from "vitest/config";
import preact from "@preact/preset-vite";

export default defineConfig({
  // Relative base so the build works from any path (GitHub Pages project sites, previews).
  base: "./",
  plugins: [preact()],
  worker: { format: "es" },
  test: {
    include: ["tests/**/*.test.ts"],
    // Recognizer fixture tests decode full-size PNGs; give them room.
    testTimeout: 120_000,
  },
});
