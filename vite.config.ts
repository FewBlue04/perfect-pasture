import { defineConfig } from "vitest/config";
import preact from "@preact/preset-vite";

export default defineConfig({
  // Relative base so the build works from any path (GitHub Pages project sites, previews).
  base: "./",
  plugins: [preact()],
  worker: { format: "es" },
  test: {
    include: ["tests/**/*.test.ts"],
    // Real-puzzle tests decode full-size PNGs and solve; the slowest takes about 4 s.
    testTimeout: 30_000,
  },
});
