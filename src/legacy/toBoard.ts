// Converts the legacy recognizer's output into the shared Board model. Goes away with the Phase 3
// recognizer, which produces a Board directly.

import type { Board, Tile } from "../core/board";
import { nearestPortalColor } from "../core/portals";

interface LegacyPoint {
  x: number;
  y: number;
}

export interface LegacyGridData {
  grid: string[][];
  width: number;
  height: number;
  horsePos: LegacyPoint | null;
  portalPairs?: { a: LegacyPoint; b: LegacyPoint; hueKey: number }[];
  debug?: { portalCells?: (LegacyPoint & { hueKey: number })[] };
}

/** Nearest palette color id for a portal hue. */
export const portalColorId = (hue: number): string => nearestPortalColor(hue).id;

export function legacyToBoard(data: LegacyGridData): Board {
  const { width, height, grid } = data;
  const key = (p: LegacyPoint) => `${p.x},${p.y}`;

  // Give every detected pair its own color id; a repeated color gets a number ("orange-2").
  const portalId = new Map<string, string>();
  const used = new Map<string, number>();
  const uniqueName = (hue: number) => {
    const id = portalColorId(hue);
    const n = (used.get(id) ?? 0) + 1;
    used.set(id, n);
    return n === 1 ? id : `${id}-${n}`;
  };
  for (const pair of data.portalPairs ?? []) {
    const id = uniqueName(pair.hueKey);
    portalId.set(key(pair.a), id);
    portalId.set(key(pair.b), id);
  }
  // Portals the recognizer couldn't pair keep a color of their own, so validation flags them.
  for (const cell of data.debug?.portalCells ?? []) {
    if (!portalId.has(key(cell))) portalId.set(key(cell), uniqueName(cell.hueKey));
  }

  const tiles: Tile[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t = grid[y][x];
      if (t === "water") tiles.push({ kind: "water" });
      else if (t === "cherry") tiles.push({ kind: "cherry" });
      else if (t === "portal") tiles.push({ kind: "portal", portal: portalId.get(`${x},${y}`) ?? "unknown" });
      else tiles.push({ kind: "grass" }); // "grass" and "horse" (the horse stands on grass)
    }
  }

  return { width, height, tiles, horse: data.horsePos ? { x: data.horsePos.x, y: data.horsePos.y } : null };
}
