// Editor operations as pure functions on immutable boards, so they are easy to test and to undo.

import {
  MAX_BOARD_SIZE,
  inBounds,
  indexOf,
  portalGroups,
  type Board,
  type Point,
  type Tile,
} from "../core/board";
import { PORTAL_COLORS } from "../core/portals";

/** What a click on the board paints. */
export type Tool = "grass" | "water" | "horse" | "cherry" | "apple" | "bee" | "portal";

/** The editor's tools in palette order, with their labels and keyboard shortcuts. */
export const TOOLS: { tool: Tool; label: string; key: string }[] = [
  { tool: "grass", label: "Grass", key: "g" },
  { tool: "water", label: "Water", key: "w" },
  { tool: "horse", label: "Horse", key: "h" },
  { tool: "cherry", label: "Cherry", key: "c" },
  { tool: "apple", label: "Golden apple", key: "a" },
  { tool: "bee", label: "Bees", key: "b" },
  { tool: "portal", label: "Portal", key: "p" },
];

/** Board size limits for the editor, in tiles per side. The maximum matches what the reader accepts. */
export const MIN_SIZE = 3;
export const MAX_SIZE = MAX_BOARD_SIZE;

/** A fresh all-grass board with the horse in the middle. */
export function blankBoard(width: number, height: number): Board {
  const w = clamp(Math.round(width), MIN_SIZE, MAX_SIZE);
  const h = clamp(Math.round(height), MIN_SIZE, MAX_SIZE);
  return {
    width: w,
    height: h,
    tiles: Array.from({ length: w * h }, (): Tile => ({ kind: "grass" })),
    horse: { x: Math.floor(w / 2), y: Math.floor(h / 2) },
  };
}

/**
 * Paints one tile. Returns the same board object when nothing changes, so callers can skip re-renders and
 * empty undo steps. The horse's tile is protected: only the horse tool changes anything there.
 */
export function applyTool(board: Board, at: Point, tool: Tool, portalColor?: string): Board {
  const i = indexOf(board, at);
  const current = board.tiles[i];
  const onHorse = board.horse !== null && board.horse.x === at.x && board.horse.y === at.y;

  if (tool === "horse") {
    if (onHorse) return board;
    const tiles = current.kind === "grass" ? board.tiles : replaceTile(board.tiles, i, { kind: "grass" });
    return { ...board, tiles, horse: { x: at.x, y: at.y } };
  }
  if (onHorse) return board;

  const next: Tile =
    tool === "portal" ? { kind: "portal", portal: portalColor ?? PORTAL_COLORS[0].id } : { kind: tool };
  if (current.kind === next.kind && current.portal === next.portal) return board;
  return { ...board, tiles: replaceTile(board.tiles, i, next) };
}

/** A board side, for adding or removing a row or column. */
export type Side = "top" | "bottom" | "left" | "right";

/** Adds (+1) or removes (−1) a row or column of grass on one side. The horse stays on its tile. */
export function resizeBoard(board: Board, side: Side, delta: 1 | -1): Board {
  const vertical = side === "top" || side === "bottom";
  const width = board.width + (vertical ? 0 : delta);
  const height = board.height + (vertical ? delta : 0);
  // Only the side being changed is checked, so a board outside the limits can still be brought back inside.
  const size = vertical ? height : width;
  if ((delta < 0 && size < MIN_SIZE) || (delta > 0 && size > MAX_SIZE)) return board;

  // Offset of old coordinates in the new board.
  const dx = side === "left" ? delta : 0;
  const dy = side === "top" ? delta : 0;

  const tiles: Tile[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ox = x - dx;
      const oy = y - dy;
      const inside = ox >= 0 && oy >= 0 && ox < board.width && oy < board.height;
      tiles.push(inside ? board.tiles[oy * board.width + ox] : { kind: "grass" });
    }
  }

  let horse: Point | null = null;
  if (board.horse) {
    const h = { x: board.horse.x + dx, y: board.horse.y + dy };
    horse = h.x >= 0 && h.y >= 0 && h.x < width && h.y < height ? h : null;
  }
  const origin = board.origin ? { x: board.origin.x - dx, y: board.origin.y - dy } : undefined;
  return origin ? { width, height, tiles, horse, origin } : { width, height, tiles, horse };
}

/**
 * The portal color to place next: `preferred` if it has fewer than 2 tiles, otherwise the first palette color
 * that does. Falls back to `preferred` (validation will then flag the extra tile).
 */
export function nextPortalColor(board: Board, preferred: string): string {
  const counts = portalCounts(board);
  if ((counts.get(preferred) ?? 0) < 2) return preferred;
  return PORTAL_COLORS.find((c) => (counts.get(c.id) ?? 0) < 2)?.id ?? preferred;
}

/** Number of tiles placed for each portal color. */
export function portalCounts(board: Board): Map<string, number> {
  return new Map([...portalGroups(board)].map(([id, tiles]) => [id, tiles.length]));
}

/**
 * Where the recognizer's flagged tiles (positions on the board as read) are now on the edited board, for those
 * still unchanged. Flags follow rows and columns added or removed on the top or left (via `origin`), and are
 * dropped once their tile is repainted or its row or column is removed.
 */
export function stillUncertain(read: Board, flagged: Point[], now: Board): Point[] {
  const o = read.origin ?? { x: 0, y: 0 };
  const n = now.origin ?? { x: 0, y: 0 };
  return flagged.flatMap((p) => {
    const q = { x: p.x + o.x - n.x, y: p.y + o.y - n.y };
    if (!inBounds(now, q)) return [];
    const before = read.tiles[indexOf(read, p)];
    const after = now.tiles[indexOf(now, q)];
    return before.kind === after.kind && before.portal === after.portal ? [q] : [];
  });
}

// ---- Undo history ----

/** The current board with its undo and redo stacks. */
export interface History {
  board: Board;
  past: Board[];
  future: Board[];
}

const HISTORY_LIMIT = 200;

/** A history with no undo or redo steps. */
export const startHistory = (board: Board): History => ({ board, past: [], future: [] });

/** Records a change from `before` to `after` as one undo step (e.g. a whole paint stroke). */
export function record(h: History, before: Board, after: Board): History {
  if (before === after) return { ...h, board: after };
  return { board: after, past: [...h.past, before].slice(-HISTORY_LIMIT), future: [] };
}

/** Steps back one change; a no-op when there is nothing to undo. */
export function undo(h: History): History {
  const prev = h.past[h.past.length - 1];
  if (!prev) return h;
  return { board: prev, past: h.past.slice(0, -1), future: [h.board, ...h.future] };
}

/** Re-applies the last undone change; a no-op when there is nothing to redo. */
export function redo(h: History): History {
  const next = h.future[0];
  if (!next) return h;
  return { board: next, past: [...h.past, h.board], future: h.future.slice(1) };
}

function replaceTile(tiles: Tile[], i: number, tile: Tile): Tile[] {
  const copy = tiles.slice();
  copy[i] = tile;
  return copy;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
