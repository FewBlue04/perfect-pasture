// Converts the legacy recognizer's output into the shared Board model. Goes away with the Phase 3
// recognizer, which produces a Board directly.

import type { Board, Tile } from "../core/board";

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

/** Rough color name for a portal hue, used in messages like "The orange portal has 1 tile". */
export function portalColorName(hue: number): string {
  const h = ((hue % 360) + 360) % 360;
  if (h < 15 || h >= 340) return "red";
  if (h < 40) return "orange";
  if (h < 75) return "yellow";
  if (h < 165) return "green";
  if (h < 215) return "light blue";
  if (h < 250) return "dark blue";
  if (h < 290) return "purple";
  return "pink";
}

export function legacyToBoard(data: LegacyGridData): Board {
  const { width, height, grid } = data;
  const key = (p: LegacyPoint) => `${p.x},${p.y}`;

  // Give every detected pair its own color id; repeat names get a number ("orange 2").
  const portalId = new Map<string, string>();
  const used = new Map<string, number>();
  const uniqueName = (hue: number) => {
    const name = portalColorName(hue);
    const n = (used.get(name) ?? 0) + 1;
    used.set(name, n);
    return n === 1 ? name : `${name} ${n}`;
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
