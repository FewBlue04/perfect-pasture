// Stage 2: classify one tile from its pixels.
//
// enclose.horse is pixel art with a small, fixed palette, so each tile kind has a distinctive mix of colors
// (measured from real screenshots):
//   water   navy (#112244, #224466), plus a brown lip on top-edge tiles
//   horse   ~40% pure white
//   cherry  dark reds (#771122, #aa2222): two cherries side by side
//   apple   gold/yellow (~50° hue) in a round shape with a soft glow
//   bee     three small bees: cyan wings (#99dddd), black, yellow
//   portal  a tall oval of one vivid color (9 colors) with a dark outline
//   cursor  the game's wall preview under the mouse pointer: teal-grey (#779999); the tile below is grass
// We measure the fraction of each color family inside the tile (ignoring the outer 10% where grid lines and
// neighbors bleed in), plus the shape of the vivid pixels, then decide with a short list of rules.

import type { TileKind } from "../core/board";
import type { RgbaImage } from "./image";

/** What a tile looks like. The horse is found separately (see index.ts); its tile reads as grass. */
export type CellKind = TileKind;

/** Fractions of a tile's sampled pixels in each color family, plus the shape of its vivid pixels. */
export interface CellFeatures {
  water: number;
  white: number;
  black: number;
  darkRed: number;
  yellow: number;
  wing: number;
  cursorGrey: number;
  vivid: number;
  /** Width / height of the vivid pixels' extent (portals are tall: ~0.6; apples round: ~1). */
  vividAspect: number;
  /** Height of the vivid pixels' extent as a fraction of the tile. */
  vividHeight: number;
  /** Circular mean hue (degrees) of the vivid pixels. */
  vividHue: number;
}

/** The classifier's verdict for one tile. */
export interface CellReading {
  kind: CellKind;
  features: CellFeatures;
  /** 0–1: how clearly the features matched the chosen kind. */
  confidence: number;
  /** For portals: the measured body hue. */
  hue?: number;
}

function hsv(r: number, g: number, b: number) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const c = max - min;
  let h = 0;
  if (c > 0) {
    if (max === r) h = ((g - b) / c) % 6;
    else if (max === g) h = (b - r) / c + 2;
    else h = (r - g) / c + 4;
  }
  return { h: (h * 60 + 360) % 360, s: max ? c / max : 0, v: max / 255 };
}

/** Near-pure white: the horse sprite. Excluded from "vivid" so the horse doesn't look like a portal. */
const isWhite = (r: number, g: number, b: number) => r >= 225 && g >= 225 && b >= 225;

/** Measures the color mix of the tile whose top-left pixel is (px, py), size `cell` pixels. */
export function measureCell(img: RgbaImage, px: number, py: number, cell: number): CellFeatures {
  // Sample about 48 pixels per side however large the tile is: enough for the fractions, and fast.
  const step = Math.max(1, Math.floor(cell / 48));
  const x0 = Math.max(0, Math.floor(px + cell * 0.1));
  const x1 = Math.min(img.width, Math.ceil(px + cell * 0.9));
  const y0 = Math.max(0, Math.floor(py + cell * 0.1));
  const y1 = Math.min(img.height, Math.ceil(py + cell * 0.9));

  let n = 0;
  let water = 0;
  let white = 0;
  let black = 0;
  let darkRed = 0;
  let yellow = 0;
  let wing = 0;
  let cursorGrey = 0;
  let vivid = 0;
  let sumCos = 0;
  let sumSin = 0;
  const vxs: number[] = [];
  const vys: number[] = [];

  for (let y = y0; y < y1; y += step) {
    for (let x = x0; x < x1; x += step) {
      const i = (y * img.width + x) * 4;
      const r = img.data[i];
      const g = img.data[i + 1];
      const b = img.data[i + 2];
      const { h, s, v } = hsv(r, g, b);
      n++;
      const pureWhite = isWhite(r, g, b);
      if (pureWhite) white++;
      else if (v <= 0.16) black++;
      if (h >= 180 && h <= 250 && s > 0.35 && v < 0.62) water++;
      if ((h >= 335 || h <= 15) && s > 0.5 && v >= 0.3 && v <= 0.72) darkRed++;
      if (h >= 35 && h <= 70 && s > 0.45 && v > 0.7) yellow++;
      if (h >= 170 && h <= 195 && s > 0.2 && s < 0.45 && v > 0.75) wing++;
      if (h >= 150 && h <= 200 && s > 0.1 && s < 0.32 && v >= 0.33 && v <= 0.66) cursorGrey++;
      // "Vivid": clearly colored and bright, unlike grass, water and outlines. Portals, apples and cherries
      // are mostly vivid; the hue and extent of these pixels tell them apart.
      if (s > 0.25 && v > 0.55 && !pureWhite) {
        vivid++;
        const a = (h * Math.PI) / 180;
        const w = s;
        sumCos += Math.cos(a) * w;
        sumSin += Math.sin(a) * w;
        vxs.push(x);
        vys.push(y);
      }
    }
  }

  // Extent of the vivid pixels, trimming 5% at each end to ignore stray sparkles.
  let vividAspect = 0;
  let vividHeight = 0;
  if (vxs.length >= 8) {
    const span = (vals: number[]) => {
      vals.sort((a, b) => a - b);
      return vals[Math.floor(vals.length * 0.95)] - vals[Math.floor(vals.length * 0.05)] + step;
    };
    const w = span(vxs);
    const h = span(vys);
    vividAspect = w / h;
    vividHeight = h / cell;
  }

  const f = (k: number) => (n ? k / n : 0);
  return {
    water: f(water),
    white: f(white),
    black: f(black),
    darkRed: f(darkRed),
    yellow: f(yellow),
    wing: f(wing),
    cursorGrey: f(cursorGrey),
    vivid: f(vivid),
    vividAspect,
    vividHeight,
    vividHue: ((Math.atan2(sumSin, sumCos) * 180) / Math.PI + 360) % 360,
  };
}

/** Confidence that a measured value clears a threshold, ramping from 0 at the threshold to 1 at 2×. */
const clear = (value: number, threshold: number) => Math.max(0, Math.min(1, value / threshold - 1));
/** Confidence from a margin past a threshold, reaching 1 at `full`. */
const ramp = (margin: number, full: number) => Math.max(0, Math.min(1, margin / full));

// Decision thresholds, as fractions of the tile's sampled pixels unless noted. Each rule's confidence is
// measured against the same threshold, so a tile just past it gets low confidence and is flagged for review.
const CURSOR_MIN = 0.35;
const WATER_MIN = 0.4;
const BEE_WING_MIN = 0.02;
const BEE_BLACK_MIN = 0.02;
const PORTAL_VIVID_MIN = 0.12;
/** Portal shape: vivid extent width/height in (min, max), height above min (fraction of the tile). */
const PORTAL_ASPECT_MIN = 0.35;
const PORTAL_ASPECT_MAX = 0.8;
const PORTAL_HEIGHT_MIN = 0.5;
/** Margin past the portal shape limits that counts as fully confident. */
const PORTAL_SHAPE_MARGIN = 0.1;
const APPLE_YELLOW_MIN = 0.15;
const CHERRY_RED_MIN = 0.08;
/** Grass confidence drops by this much per unit of vivid color, reaching 0 at 20% of the tile. */
const GRASS_VIVID_PENALTY = 5;

/** Decides a tile's kind from its measured features, with a 0–1 confidence. Rules are checked in order. */
export function classifyCell(f: CellFeatures): CellReading {
  // The wall preview hides the tile under it; the game only shows it over grass.
  if (f.cursorGrey > CURSOR_MIN) {
    return { kind: "grass", features: f, confidence: clear(f.cursorGrey, CURSOR_MIN) };
  }

  if (f.water > WATER_MIN) return { kind: "water", features: f, confidence: clear(f.water, WATER_MIN) };

  // Bees: black stripes and cyan wings, which nothing else has.
  if (f.wing > BEE_WING_MIN && f.black > BEE_BLACK_MIN) {
    return {
      kind: "bee",
      features: f,
      confidence: Math.min(clear(f.wing, BEE_WING_MIN), clear(f.black, BEE_BLACK_MIN)),
    };
  }

  // Portals: a tall oval of one vivid color.
  if (
    f.vivid > PORTAL_VIVID_MIN &&
    f.vividAspect > PORTAL_ASPECT_MIN &&
    f.vividAspect < PORTAL_ASPECT_MAX &&
    f.vividHeight > PORTAL_HEIGHT_MIN
  ) {
    return {
      kind: "portal",
      features: f,
      hue: f.vividHue,
      // Real portals measure vivid ≈ 0.48, aspect ≈ 0.65, height ≈ 0.68 of the tile.
      confidence: Math.min(
        clear(f.vivid, PORTAL_VIVID_MIN),
        ramp(PORTAL_ASPECT_MAX - f.vividAspect, PORTAL_SHAPE_MARGIN),
        ramp(f.vividHeight - PORTAL_HEIGHT_MIN, PORTAL_SHAPE_MARGIN),
      ),
    };
  }

  // Golden apple: gold, and round (not tall like a yellow portal).
  if (f.yellow > APPLE_YELLOW_MIN && f.vividAspect >= PORTAL_ASPECT_MAX) {
    return { kind: "apple", features: f, confidence: clear(f.yellow, APPLE_YELLOW_MIN) };
  }

  // Cherries: enough dark red. Red portals were already taken by the shape rule above.
  if (f.darkRed > CHERRY_RED_MIN) {
    return { kind: "cherry", features: f, confidence: clear(f.darkRed, CHERRY_RED_MIN) };
  }

  // Grass. Confidence drops if the tile has a lot of unexplained color.
  return { kind: "grass", features: f, confidence: Math.max(0, 1 - f.vivid * GRASS_VIVID_PENALTY) };
}
