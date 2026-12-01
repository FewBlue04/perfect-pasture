// Draws a Board on a canvas with the pixel-art sprites: tiles, items, portals with pair numbers, the horse,
// and optionally a solved pen (wheat, gold edge) with its walls, problem and uncertain tiles, the hovered
// tile with its portal partner, and the original screenshot as a translucent overlay.

import { horseIndex, indexOf, pointOf, portalGroups, type Board, type Point } from "../core/board";
import { PORTAL_COLORS, portalHex } from "../core/portals";
import { BOARD_COLORS as C, drawSprite } from "./sprites";

/** Where the board sits inside the source screenshot, for the comparison overlay. */
export interface ScreenshotOverlay {
  image: HTMLImageElement;
  /** Top-left corner of tile (0, 0) in the screenshot, and the tile size, in screenshot pixels. */
  x0: number;
  y0: number;
  cell: number;
  /** Board tile (x, y) shows screenshot tile (x − colOffset, y − rowOffset); set from `Board.origin`. */
  colOffset: number;
  rowOffset: number;
  opacity: number;
}

/** What to draw on the board canvas. */
export interface DrawOptions {
  board: Board;
  /** Tile size in CSS pixels. */
  cell: number;
  solution?: { walls: Point[]; pen: Set<number> } | null;
  highlight?: Point[];
  /** Tiles the recognizer wasn't sure about (amber dashed outline). */
  uncertain?: Point[];
  hover?: Point | null;
  overlay?: ScreenshotOverlay | null;
}

/** Draws the board at `cell` CSS pixels per tile, sizing the canvas for the device pixel ratio. */
export function drawBoard(canvas: HTMLCanvasElement, opts: DrawOptions) {
  const { board, cell } = opts;
  const dpr = window.devicePixelRatio || 1;
  const w = board.width * cell;
  const h = board.height * cell;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, w, h);

  const walls = new Set((opts.solution?.walls ?? []).map((p) => indexOf(board, p)));
  const pen = opts.solution?.pen ?? new Set<number>();
  const horse = horseIndex(board);
  const pairNumber = portalPairNumbers(board);
  const inPen = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < board.width && y < board.height && pen.has(y * board.width + x);

  for (let y = 0; y < board.height; y++) {
    for (let x = 0; x < board.width; x++) {
      const i = y * board.width + x;
      const tile = board.tiles[i];
      const px = x * cell;
      const py = y * cell;
      const wheat = pen.has(i);

      // Ground
      ctx.fillStyle =
        tile.kind === "water" ? C.water : wheat ? C.wheat : (x + y) % 2 ? C.grassDark : C.grassLight;
      ctx.fillRect(px, py, cell, cell);
      if (tile.kind === "water") drawSprite(ctx, "water", px, py, cell);
      else if (wheat) {
        ctx.globalAlpha = 0.85;
        drawSprite(ctx, "wheat", px, py, cell);
        ctx.globalAlpha = 1;
      } else if (tile.kind === "grass" && i !== horse && !walls.has(i) && (x * 7 + y * 11) % 6 === 0) {
        // A tuft on about 1 in 6 plain grass tiles, in a fixed scattered pattern so it never flickers.
        drawSprite(ctx, "tuft", px, py, cell);
      }

      // Pasture edge
      if (wheat) {
        const e = Math.max(2, Math.round(cell / 15));
        ctx.fillStyle = C.wheatEdge;
        if (!inPen(x, y - 1)) ctx.fillRect(px, py, cell, e);
        if (!inPen(x, y + 1)) ctx.fillRect(px, py + cell - e, cell, e);
        if (!inPen(x - 1, y)) ctx.fillRect(px, py, e, cell);
        if (!inPen(x + 1, y)) ctx.fillRect(px + cell - e, py, e, cell);
      }

      // Contents
      if (walls.has(i)) drawSprite(ctx, "wall", px, py, cell);
      else if (i === horse) drawSprite(ctx, "horse", px, py, cell);
      else if (tile.kind === "cherry") drawSprite(ctx, "cherry", px, py, cell);
      else if (tile.kind === "apple") drawSprite(ctx, "apple", px, py, cell);
      else if (tile.kind === "bee") drawSprite(ctx, "bee", px, py, cell);
      else if (tile.kind === "portal") {
        drawSprite(ctx, "portal", px, py, cell, portalHex(tile.portal ?? ""));
        drawBadge(ctx, px, py, cell, pairNumber.get(tile.portal ?? ""));
      }
    }
  }

  if (opts.overlay && opts.overlay.opacity > 0) drawOverlay(ctx, opts.overlay, cell, w, h);

  ctx.save();
  ctx.setLineDash([5, 4]);
  for (const p of opts.uncertain ?? []) strokeTile(ctx, p, cell, C.uncertain, 3, 1.5);
  ctx.restore();
  for (const p of opts.highlight ?? []) strokeTile(ctx, p, cell, C.problem, 3, 1.5);

  if (opts.hover) {
    ring(ctx, opts.hover, cell);
    const tile = board.tiles[indexOf(board, opts.hover)];
    if (tile?.kind === "portal") {
      for (const j of portalGroups(board).get(tile.portal ?? "") ?? []) {
        const q = pointOf(board, j);
        if (q.x === opts.hover.x && q.y === opts.hover.y) continue;
        ring(ctx, q, cell);
        ctx.save();
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = C.cream;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo((opts.hover.x + 0.5) * cell, (opts.hover.y + 0.5) * cell);
        ctx.lineTo((q.x + 0.5) * cell, (q.y + 0.5) * cell);
        ctx.stroke();
        ctx.restore();
      }
    }
  }
}

/** Pair numbers 1–9 follow the palette order, so a color always shows the same number. */
function portalPairNumbers(board: Board): Map<string, number> {
  const numbers = new Map<string, number>();
  let extra = PORTAL_COLORS.length;
  for (const id of portalGroups(board).keys()) {
    const k = PORTAL_COLORS.findIndex((c) => c.id === id);
    numbers.set(id, k >= 0 ? k + 1 : ++extra);
  }
  return numbers;
}

function drawBadge(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  cell: number,
  n: number | undefined,
) {
  if (n === undefined || cell < 18) return;
  const r = cell * 0.19;
  const cx = px + cell - r - 1;
  const cy = py + cell - r - 1;
  ctx.fillStyle = C.ink;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = C.cream;
  ctx.font = `700 ${Math.round(cell * 0.26)}px Inter, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(n), cx, cy + 0.5);
}

function drawOverlay(
  ctx: CanvasRenderingContext2D,
  o: ScreenshotOverlay,
  cell: number,
  w: number,
  h: number,
) {
  const scale = cell / o.cell;
  const iw = o.image.naturalWidth || o.image.width;
  const ih = o.image.naturalHeight || o.image.height;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = o.opacity;
  ctx.drawImage(
    o.image,
    o.colOffset * cell - o.x0 * scale,
    o.rowOffset * cell - o.y0 * scale,
    iw * scale,
    ih * scale,
  );
  ctx.restore();
}

function strokeTile(
  ctx: CanvasRenderingContext2D,
  p: Point,
  cell: number,
  color: string,
  width: number,
  inset: number,
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.strokeRect(p.x * cell + inset, p.y * cell + inset, cell - 2 * inset, cell - 2 * inset);
}

/** Cream ring with a dark inner line: readable on grass, water, and wheat. */
function ring(ctx: CanvasRenderingContext2D, p: Point, cell: number) {
  strokeTile(ctx, p, cell, C.cream, 3, 1.5);
  strokeTile(ctx, p, cell, C.ink, 2, 4);
}
