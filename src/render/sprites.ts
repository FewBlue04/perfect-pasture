// Original 16×16 pixel-art sprites, as lists of filled rectangles. The same data draws the board (canvas)
// and the small icons in the UI (SVG), so both always match.

export type Rect = readonly [x: number, y: number, w: number, h: number, color: string];

/** Placeholder color replaced by the portal's own color when drawing. */
export const TINT = "tint";

const OUTLINE = "rgba(31,42,30,0.55)";

/** Every sprite, keyed by name. Coordinates are in a 16×16 grid. */
export const SPRITES = {
  tuft: [
    [4, 10, 1, 2, "#6A9F55"],
    [5, 9, 1, 3, "#6A9F55"],
    [6, 10, 1, 2, "#6A9F55"],
    [10, 4, 1, 2, "#6A9F55"],
    [11, 3, 1, 3, "#6A9F55"],
    [12, 4, 1, 2, "#6A9F55"],
  ],
  water: [
    [2, 4, 4, 1, "#4E83B6"],
    [9, 9, 5, 1, "#4E83B6"],
    [4, 12, 3, 1, "#3F72A3"],
  ],
  wheat: [
    [3, 10, 1, 4, "#B98A2E"],
    [2, 5, 3, 4, "#F5D985"],
    [3, 4, 1, 6, "#D4A23C"],
    [8, 8, 1, 6, "#B98A2E"],
    [7, 3, 3, 4, "#F5D985"],
    [8, 2, 1, 6, "#D4A23C"],
    [12, 11, 1, 3, "#B98A2E"],
    [11, 6, 3, 4, "#F5D985"],
    [12, 5, 1, 6, "#D4A23C"],
  ],
  horse: [
    [4, 2, 1, 2, "#FBF8EF"],
    [1, 4, 5, 2, "#FBF8EF"],
    [4, 6, 2, 2, "#FBF8EF"],
    [4, 7, 9, 4, "#FBF8EF"],
    [5, 10, 7, 1, "#E3DACA"],
    [4, 11, 1, 2, "#FBF8EF"],
    [6, 11, 1, 2, "#FBF8EF"],
    [10, 11, 1, 2, "#FBF8EF"],
    [12, 11, 1, 2, "#FBF8EF"],
    [4, 13, 1, 1, "#5A3716"],
    [6, 13, 1, 1, "#5A3716"],
    [10, 13, 1, 1, "#5A3716"],
    [12, 13, 1, 1, "#5A3716"],
    [5, 3, 1, 5, "#7A4A22"],
    [13, 7, 1, 1, "#7A4A22"],
    [14, 8, 1, 3, "#7A4A22"],
    [2, 4, 1, 1, "#1F2A1E"],
    [1, 5, 1, 1, "#C9BFAE"],
  ],
  cherry: [
    [5, 5, 1, 3, "#3E7A2E"],
    [6, 4, 1, 1, "#3E7A2E"],
    [7, 3, 2, 1, "#3E7A2E"],
    [9, 4, 1, 1, "#3E7A2E"],
    [10, 5, 1, 3, "#3E7A2E"],
    [9, 1, 3, 1, "#5FA34A"],
    [10, 2, 3, 1, "#5FA34A"],
    [4, 8, 3, 1, "#5A0E18"],
    [3, 9, 5, 1, "#5A0E18"],
    [2, 10, 7, 3, "#5A0E18"],
    [3, 13, 5, 1, "#5A0E18"],
    [4, 14, 3, 1, "#5A0E18"],
    [4, 9, 3, 1, "#D7263D"],
    [3, 10, 5, 3, "#D7263D"],
    [4, 13, 3, 1, "#D7263D"],
    [9, 8, 3, 1, "#5A0E18"],
    [8, 9, 5, 1, "#5A0E18"],
    [7, 10, 7, 3, "#5A0E18"],
    [8, 13, 5, 1, "#5A0E18"],
    [9, 14, 3, 1, "#5A0E18"],
    [9, 9, 3, 1, "#B81D33"],
    [8, 10, 5, 3, "#B81D33"],
    [9, 13, 3, 1, "#B81D33"],
    [4, 10, 1, 1, "#FFB3BD"],
    [9, 10, 1, 1, "#FFB3BD"],
  ],
  apple: [
    [5, 4, 6, 1, "#7A4E16"],
    [4, 5, 8, 1, "#7A4E16"],
    [3, 6, 10, 7, "#7A4E16"],
    [4, 13, 8, 1, "#7A4E16"],
    [5, 14, 6, 1, "#7A4E16"],
    [5, 5, 6, 1, "#F0C43A"],
    [4, 6, 8, 7, "#F0C43A"],
    [5, 13, 6, 1, "#F0C43A"],
    [10, 7, 2, 6, "#CF9A22"],
    [6, 12, 4, 1, "#CF9A22"],
    [5, 7, 2, 2, "#FFF3B0"],
    [8, 2, 1, 3, "#5A3716"],
    [9, 2, 3, 1, "#4E9A3E"],
    [10, 3, 2, 1, "#4E9A3E"],
  ],
  bee: [
    [6, 2, 3, 4, "#DDF2F7"],
    [9, 3, 3, 3, "#C4E6EF"],
    [3, 6, 10, 6, "#1F2A1E"],
    [4, 7, 8, 4, "#F4C430"],
    [7, 7, 1, 4, "#1F2A1E"],
    [10, 7, 1, 4, "#1F2A1E"],
    [4, 7, 2, 4, "#1F2A1E"],
    [4, 8, 1, 1, "#FFFCF4"],
    [13, 8, 1, 2, "#1F2A1E"],
  ],
  portal: [
    [6, 1, 4, 1, OUTLINE],
    [5, 2, 6, 1, OUTLINE],
    [4, 3, 8, 1, OUTLINE],
    [3, 4, 10, 8, OUTLINE],
    [4, 12, 8, 1, OUTLINE],
    [5, 13, 6, 1, OUTLINE],
    [6, 14, 4, 1, OUTLINE],
    [6, 2, 4, 1, TINT],
    [5, 3, 6, 1, TINT],
    [4, 4, 8, 8, TINT],
    [5, 12, 6, 1, TINT],
    [6, 13, 4, 1, TINT],
    [6, 5, 4, 6, "rgba(255,255,255,0.28)"],
    [7, 7, 2, 2, "rgba(255,255,255,0.7)"],
    [5, 4, 1, 1, "rgba(255,255,255,0.9)"],
  ],
  wall: [
    [1, 2, 14, 13, "#4A2C10"],
    [2, 3, 12, 11, "#9A6431"],
    [2, 3, 12, 3, "#BD8547"],
    [2, 8, 12, 1, "#6E431D"],
    [2, 11, 12, 1, "#6E431D"],
    [3, 4, 1, 1, "#3B240E"],
    [12, 4, 1, 1, "#3B240E"],
    [3, 12, 1, 1, "#3B240E"],
    [12, 12, 1, 1, "#3B240E"],
  ],
} as const satisfies Record<string, readonly Rect[]>;

/** The name of a sprite in `SPRITES`. */
export type SpriteName = keyof typeof SPRITES;

/** Board colors shared by the canvas renderer and the UI. */
export const BOARD_COLORS = {
  grassLight: "#8BC273",
  grassDark: "#82B96A",
  water: "#2E5A86",
  wheat: "#E9C462",
  wheatEdge: "#A87418",
  frame: "#6E4A28",
  ink: "#1F2A1E",
  cream: "#FFFCF4",
  /** Outline of a tile the recognizer is unsure about. */
  uncertain: "#E89B00",
  /** Outline of a tile with a problem (see validate.ts). */
  problem: "#D93636",
} as const;

/** Draws a sprite into a size×size square at (px, py), snapping edges to whole pixels. */
export function drawSprite(
  ctx: CanvasRenderingContext2D,
  name: SpriteName,
  px: number,
  py: number,
  size: number,
  tint = "#888888",
) {
  const s = size / 16;
  for (const [x, y, w, h, color] of SPRITES[name] as readonly Rect[]) {
    ctx.fillStyle = color === TINT ? tint : color;
    const x0 = Math.round(px + x * s);
    const y0 = Math.round(py + y * s);
    ctx.fillRect(x0, y0, Math.round(px + (x + w) * s) - x0, Math.round(py + (y + h) * s) - y0);
  }
}
