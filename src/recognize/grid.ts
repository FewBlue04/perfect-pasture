// Stage 1: find the tile grid.
//
// The game draws a thin, slightly lighter line between tiles across the whole board. For every column of
// pixels we measure how much it looks like such a line (brighter than the pixels 2 px to either side),
// summed down the image; the same for rows. Then we try every plausible tile count and score how well an
// evenly spaced comb of lines matches. Tiles are square, so both axes share one tile size.
//
// A grid twice as coarse also lands on real lines (every other one), so among sizes that score nearly as
// well as the best, we take the finest. A grid twice as fine puts half its lines in the middle of tiles,
// where there are no lines, which pulls its score down.

import { MAX_BOARD_SIZE } from "../core/board";
import { luminance, type RgbaImage } from "./image";

/** The fitted tile grid. */
export interface GridFit {
  cols: number;
  rows: number;
  /** Tile size in pixels (square). */
  cell: number;
  /** Pixel position of the top-left corner of tile (0, 0). */
  x0: number;
  y0: number;
  /** Mean line strength at the fitted line positions, relative to the image's average (higher is better). */
  score: number;
}

const MIN_TILES = 5;
const MAX_TILES = MAX_BOARD_SIZE;

/** How "line-like" each pixel column (axis = "x") or row ("y") is. */
export function lineProfile(img: RgbaImage, axis: "x" | "y"): Float32Array {
  const L = luminance(img);
  const { width: w, height: h } = img;
  const n = axis === "x" ? w : h;
  const profile = new Float32Array(n);
  // Grid lines are 1–2 px wide, so compare each pixel with the pixels 2 px to either side.
  const d = 2;
  for (let a = d; a < n - d; a++) {
    let sum = 0;
    const m = axis === "x" ? h : w;
    for (let b = 0; b < m; b++) {
      const at = (k: number) => (axis === "x" ? L[b * w + k] : L[k * w + b]);
      const ridge = at(a) - (at(a - d) + at(a + d)) / 2;
      // Cap each pixel's contribution so a few high-contrast sprite edges can't outweigh a faint line.
      if (ridge > 0) sum += Math.min(ridge, 40);
    }
    profile[a] = sum / m;
  }
  return profile;
}

/**
 * How well an evenly spaced comb of lines at start + k·period (k = 1..count−1) matches the profile. Uses
 * the weaker lines (20th percentile), not the average: the true grid has a line at every position, while a
 * comb that matches some other repeating pattern (a maze of water shapes, say) hits a few very strong edges
 * and misses elsewhere.
 */
function combScore(profile: Float32Array, start: number, period: number, count: number): number {
  // Allow each line to be off by 2% of a tile, for rounding and resampling in scaled screenshots.
  const tol = Math.max(1, Math.round(period * 0.02));
  const strengths: number[] = [];
  for (let k = 1; k < count; k++) {
    const c = Math.round(start + k * period);
    let best = 0;
    for (let j = c - tol; j <= c + tol; j++)
      if (j >= 0 && j < profile.length && profile[j] > best) best = profile[j];
    strengths.push(best);
  }
  if (!strengths.length) return 0;
  strengths.sort((a, b) => a - b);
  return strengths[Math.floor(strengths.length * 0.2)];
}

/** Best (start, period) for `count` tiles along one axis of length `length`, near an even split. */
export function fitAxis(profile: Float32Array, length: number, count: number) {
  const nominal = length / count;
  let best = { score: -1, start: 0, period: nominal };
  // Try tile sizes within ±3% of an even split (the board may not fill the image exactly).
  for (let f = 0.97; f <= 1.0301; f += 0.0025) {
    const period = nominal * f;
    const slack = length - period * count;
    // Screenshots are cropped to the board: the grid may leave a small margin but never overhang the image.
    if (slack < -period * 0.15) continue;
    // The board may not start exactly at the image edge: try offsets across the leftover margin.
    const lo = Math.min(0, slack) - period * 0.05;
    const hi = Math.max(0, slack) + period * 0.05;
    for (let start = lo; start <= hi; start += 0.5) {
      const score = combScore(profile, start, period, count);
      if (score > best.score) best = { score, start, period };
    }
  }
  return best;
}

/** Finds the tile grid in a screenshot cropped to the board. Throws if no grid stands out. */
export function findGrid(img: RgbaImage): GridFit {
  const px = lineProfile(img, "x");
  const py = lineProfile(img, "y");
  const baseline = (p: Float32Array) => p.reduce((a, b) => a + b, 0) / p.length || 1;
  const bx = baseline(px);
  const by = baseline(py);

  const candidates: GridFit[] = [];
  for (let cols = MIN_TILES; cols <= MAX_TILES; cols++) {
    const fx = fitAxis(px, img.width, cols);
    const rows = Math.round(img.height / fx.period);
    if (rows < MIN_TILES || rows > MAX_TILES) continue;
    // Square tiles: rows use the same tile size, refined only slightly.
    const fy = fitAxis(py, img.height, rows);
    if (Math.abs(fy.period - fx.period) / fx.period > 0.03) continue;
    const score = (fx.score / bx + fy.score / by) / 2;
    candidates.push({ cols, rows, cell: (fx.period + fy.period) / 2, x0: fx.start, y0: fy.start, score });
  }
  if (!candidates.length) throw new Error("No tile grid found in the image.");

  // A grid that matches no real lines scores at the noise level (most candidates). The true grid and its
  // coarser multiples (every 2nd, 3rd... line) all stand far above it. Shrinking a screenshot blurs some
  // 1-px lines more than others, so a coarser multiple can even outscore the true grid; we therefore take
  // the finest grid that clearly stands out, rather than the top scorer.
  const scores = candidates.map((c) => c.score).sort((a, b) => a - b);
  const noise = scores[Math.floor(scores.length / 2)];
  const top = scores[scores.length - 1];
  // Measured on the 12 real puzzles at full, 75% and 50% size: the true grid scores at least 8.3× noise,
  // and grids finer than it at most 2.94× noise, never above 58% of this threshold. Coarser grids can score
  // as high as the true one, which the finest-first pick handles (docs/data/numbers.json, gridCases).
  const threshold = Math.max(2.5 * noise, 0.25 * top);
  return candidates.filter((c) => c.score >= threshold).sort((a, b) => b.cols - a.cols)[0];
}
