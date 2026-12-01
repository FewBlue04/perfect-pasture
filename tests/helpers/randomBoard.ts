// Random small boards for the brute-force cross-check (tests/solver/solver.test.ts). Shared with
// scripts/docs-images.mjs, which reports how those boards break down.
import type { Board, Tile } from "../../src/core/board";

/** Number of random boards in the cross-check. */
export const RANDOM_BOARD_COUNT = 200;

/** Wall limit used for each seed: 0..5. */
export const maxWallsFor = (seed: number) => seed % 6;

/** Deterministic PRNG so failures are reproducible. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

/** A 5–6 × 5–6 board like real maps: a mostly-water border with a few gaps, and a varied interior. */
export function randomBoard(seed: number): Board {
  const rand = rng(seed);
  const width = 5 + Math.floor(rand() * 2);
  const height = 5 + Math.floor(rand() * 2);
  const tiles: Tile[] = [];
  for (let i = 0; i < width * height; i++) {
    const x = i % width;
    const y = Math.floor(i / width);
    const edge = x === 0 || y === 0 || x === width - 1 || y === height - 1;
    const r = rand();
    if (edge) tiles.push({ kind: r < 0.85 ? "water" : r < 0.88 ? "cherry" : "grass" });
    else
      tiles.push({
        kind: r < 0.2 ? "water" : r < 0.28 ? "cherry" : r < 0.33 ? "apple" : r < 0.43 ? "bee" : "grass",
      });
  }
  // Optional portal pair somewhere.
  if (rand() < 0.5) {
    tiles[Math.floor(rand() * tiles.length)] = { kind: "portal", portal: "x" };
    tiles[Math.floor(rand() * tiles.length)] = { kind: "portal", portal: "x" };
  }
  // Horse on an interior tile.
  const hx = 1 + Math.floor(rand() * (width - 2));
  const hy = 1 + Math.floor(rand() * (height - 2));
  tiles[hy * width + hx] = { kind: "grass" };
  return { width, height, tiles, horse: { x: hx, y: hy } };
}
