// Draws a Board on a canvas: tiles, items, portals, the horse, and optionally a solved pen with its walls,
// highlighted problem tiles, the hovered tile, and the original screenshot as a translucent overlay.

import { horseIndex, indexOf, portalGroups, type Board, type Point } from "../core/board";
import { PORTAL_COLORS, portalHex } from "../core/portals";

/** Where the board sits inside the source screenshot, for the comparison overlay. */
export interface ScreenshotOverlay {
  image: CanvasImageSource;
  /** Pixel position of tile (0, 0)'s top-left corner in the screenshot, and tile size in screenshot pixels. */
  x0: number;
  y0: number;
  cellW: number;
  cellH: number;
  /** Board tile (x, y) shows screenshot tile (x − colOffset, y − rowOffset); changes when rows/cols are added. */
  colOffset: number;
  rowOffset: number;
  opacity: number;
}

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

const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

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
  ctx.clearRect(0, 0, w, h);

  const walls = new Set((opts.solution?.walls ?? []).map((p) => indexOf(board, p)));
  const pen = opts.solution?.pen ?? null;
  const horse = horseIndex(board);
  const pairNumber = portalPairNumbers(board);

  for (let y = 0; y < board.height; y++) {
    for (let x = 0; x < board.width; x++) {
      const i = y * board.width + x;
      const tile = board.tiles[i];
      const px = x * cell;
      const py = y * cell;

      // Ground
      if (tile.kind === "water") {
        ctx.fillStyle = "#16324f";
        ctx.fillRect(px, py, cell, cell);
        ctx.fillStyle = "#1d4166";
        ctx.fillRect(px + cell * 0.12, py + cell * 0.12, cell * 0.76, cell * 0.76);
      } else {
        ctx.fillStyle = (x + y) % 2 === 0 ? "#3f8a4f" : "#397f48";
        ctx.fillRect(px, py, cell, cell);
      }
      if (pen?.has(i)) {
        ctx.fillStyle = "rgba(255, 176, 0, 0.32)";
        ctx.fillRect(px, py, cell, cell);
      }

      // Contents
      if (walls.has(i)) drawWall(ctx, px, py, cell);
      else if (i === horse) drawEmoji(ctx, "🐴", px, py, cell, 0.72);
      else if (tile.kind === "cherry") drawEmoji(ctx, "🍒", px, py, cell, 0.62);
      else if (tile.kind === "bee") drawEmoji(ctx, "🐝", px, py, cell, 0.6);
      else if (tile.kind === "apple") drawGoldenApple(ctx, px, py, cell);
      else if (tile.kind === "portal")
        drawPortal(ctx, px, py, cell, portalHex(tile.portal ?? ""), pairNumber.get(tile.portal ?? ""));
    }
  }

  // Faint grid lines
  ctx.strokeStyle = "rgba(0, 0, 0, 0.18)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 1; x < board.width; x++) line(ctx, x * cell + 0.5, 0, x * cell + 0.5, h);
  for (let y = 1; y < board.height; y++) line(ctx, 0, y * cell + 0.5, w, y * cell + 0.5);
  ctx.stroke();

  if (pen && pen.size) drawPenOutline(ctx, board, pen, cell);

  if (opts.overlay && opts.overlay.opacity > 0) drawOverlay(ctx, opts.overlay, cell, w, h);

  ctx.save();
  ctx.setLineDash([5, 4]);
  for (const p of opts.uncertain ?? []) strokeTile(ctx, p, cell, "#ffb000", 3);
  ctx.restore();
  for (const p of opts.highlight ?? []) strokeTile(ctx, p, cell, "#ff4d4d", 3);

  if (opts.hover) {
    strokeTile(ctx, opts.hover, cell, "#ffffff", 2);
    const tile = board.tiles[indexOf(board, opts.hover)];
    if (tile?.kind === "portal") {
      const group = portalGroups(board).get(tile.portal ?? "") ?? [];
      for (const j of group) {
        const q = { x: j % board.width, y: Math.floor(j / board.width) };
        if (q.x === opts.hover.x && q.y === opts.hover.y) continue;
        strokeTile(ctx, q, cell, "#ffffff", 2);
        ctx.save();
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = "rgba(255,255,255,0.85)";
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

/** Pair numbers 1–8 follow the palette order, so a color always shows the same number. */
function portalPairNumbers(board: Board): Map<string, number> {
  const numbers = new Map<string, number>();
  let extra = PORTAL_COLORS.length;
  for (const id of portalGroups(board).keys()) {
    const k = PORTAL_COLORS.findIndex((c) => c.id === id);
    numbers.set(id, k >= 0 ? k + 1 : ++extra);
  }
  return numbers;
}

function drawEmoji(
  ctx: CanvasRenderingContext2D,
  emoji: string,
  px: number,
  py: number,
  cell: number,
  scale: number,
) {
  ctx.font = `${Math.round(cell * scale)}px ${EMOJI_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(emoji, px + cell / 2, py + cell / 2 + cell * 0.04);
}

function drawGoldenApple(ctx: CanvasRenderingContext2D, px: number, py: number, cell: number) {
  const cx = px + cell / 2;
  const cy = py + cell * 0.55;
  const r = cell * 0.27;
  ctx.fillStyle = "rgba(255, 230, 120, 0.35)";
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.45, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.4, r * 0.1, cx, cy, r);
  g.addColorStop(0, "#fff3a0");
  g.addColorStop(1, "#e2b627");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#5a3a12";
  ctx.lineWidth = Math.max(1, cell * 0.05);
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.15, cy - r * 1.45);
  ctx.stroke();
  ctx.fillStyle = "#3fae4f";
  ctx.beginPath();
  ctx.ellipse(cx + r * 0.45, cy - r * 1.25, r * 0.38, r * 0.18, -0.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawPortal(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  cell: number,
  hex: string,
  pairNumber: number | undefined,
) {
  const cx = px + cell / 2;
  const cy = py + cell / 2;
  ctx.fillStyle = hex;
  ctx.strokeStyle = "rgba(0, 0, 0, 0.55)";
  ctx.lineWidth = Math.max(1.5, cell * 0.06);
  ctx.beginPath();
  ctx.ellipse(cx, cy, cell * 0.24, cell * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (pairNumber !== undefined && cell >= 16) {
    ctx.font = `bold ${Math.round(cell * 0.34)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(2, cell * 0.08);
    ctx.strokeStyle = "rgba(0, 0, 0, 0.7)";
    ctx.strokeText(String(pairNumber), cx, cy + 1);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(String(pairNumber), cx, cy + 1);
  }
}

function drawWall(ctx: CanvasRenderingContext2D, px: number, py: number, cell: number) {
  const pad = cell * 0.08;
  ctx.fillStyle = "#8a5a2b";
  ctx.fillRect(px + pad, py + pad, cell - 2 * pad, cell - 2 * pad);
  ctx.fillStyle = "#b07a3e";
  ctx.fillRect(px + pad, py + pad, cell - 2 * pad, (cell - 2 * pad) * 0.35);
  ctx.strokeStyle = "#4a2e12";
  ctx.lineWidth = Math.max(1, cell * 0.05);
  ctx.strokeRect(px + pad, py + pad, cell - 2 * pad, cell - 2 * pad);
}

function drawPenOutline(ctx: CanvasRenderingContext2D, board: Board, pen: Set<number>, cell: number) {
  ctx.strokeStyle = "#ffb000";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const i of pen) {
    const x = i % board.width;
    const y = Math.floor(i / board.width);
    const inPen = (dx: number, dy: number) => {
      const nx = x + dx;
      const ny = y + dy;
      return nx >= 0 && ny >= 0 && nx < board.width && ny < board.height && pen.has(ny * board.width + nx);
    };
    const l = x * cell + 1;
    const t = y * cell + 1;
    const r = (x + 1) * cell - 1;
    const b = (y + 1) * cell - 1;
    if (!inPen(0, -1)) line(ctx, l, t, r, t);
    if (!inPen(0, 1)) line(ctx, l, b, r, b);
    if (!inPen(-1, 0)) line(ctx, l, t, l, b);
    if (!inPen(1, 0)) line(ctx, r, t, r, b);
  }
  ctx.stroke();
}

function drawOverlay(
  ctx: CanvasRenderingContext2D,
  o: ScreenshotOverlay,
  cell: number,
  w: number,
  h: number,
) {
  const scaleX = cell / o.cellW;
  const scaleY = cell / o.cellH;
  const img = o.image as HTMLImageElement;
  const iw = img.naturalWidth || (img as unknown as { width: number }).width;
  const ih = img.naturalHeight || (img as unknown as { height: number }).height;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.globalAlpha = o.opacity;
  ctx.drawImage(
    o.image,
    o.colOffset * cell - o.x0 * scaleX,
    o.rowOffset * cell - o.y0 * scaleY,
    iw * scaleX,
    ih * scaleY,
  );
  ctx.restore();
}

function strokeTile(ctx: CanvasRenderingContext2D, p: Point, cell: number, color: string, width: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.strokeRect(p.x * cell + width / 2, p.y * cell + width / 2, cell - width, cell - width);
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
}
