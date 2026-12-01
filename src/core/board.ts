// The board model shared by the recognizer, editor, solver, and renderer.

export type TileKind = "grass" | "water" | "cherry" | "apple" | "bee" | "portal";

export interface Tile {
  kind: TileKind;
  /** Portal color id. Two portal tiles with the same color form a teleport pair. */
  portal?: string;
}

export interface Point {
  x: number;
  y: number;
}

export interface Board {
  width: number;
  height: number;
  /** Row-major: the tile at (x, y) is tiles[y * width + x]. */
  tiles: Tile[];
  /** The horse stands on a grass tile. Null when no horse has been found or placed. */
  horse: Point | null;
}

export const indexOf = (board: Board, p: Point): number => p.y * board.width + p.x;

export const pointOf = (board: Board, i: number): Point => ({
  x: i % board.width,
  y: Math.floor(i / board.width),
});

export const inBounds = (board: Board, p: Point): boolean =>
  p.x >= 0 && p.y >= 0 && p.x < board.width && p.y < board.height;

export const isEdge = (board: Board, i: number): boolean => {
  const { x, y } = pointOf(board, i);
  return x === 0 || y === 0 || x === board.width - 1 || y === board.height - 1;
};

export const horseIndex = (board: Board): number => (board.horse ? indexOf(board, board.horse) : -1);

/** The horse can stand on any tile except water. */
export const isPassable = (tile: Tile): boolean => tile.kind !== "water";

/** Walls can only be built on empty grass, never under the horse. */
export const canWall = (board: Board, i: number): boolean =>
  board.tiles[i].kind === "grass" && i !== horseIndex(board);

/** Tile indices grouped by portal color. */
export function portalGroups(board: Board): Map<string, number[]> {
  const groups = new Map<string, number[]>();
  board.tiles.forEach((tile, i) => {
    if (tile.kind !== "portal" || tile.portal === undefined) return;
    const group = groups.get(tile.portal);
    if (group) group.push(i);
    else groups.set(tile.portal, [i]);
  });
  return groups;
}

/**
 * Where the horse can go from tile i in one move: the 4 orthogonal neighbors that aren't water, plus the
 * other portal of the same color when i is a portal. Walls are not considered here.
 */
export function buildNeighbors(board: Board): number[][] {
  const { width, height, tiles } = board;
  const neighbors: number[][] = tiles.map(() => []);
  for (let i = 0; i < tiles.length; i++) {
    if (!isPassable(tiles[i])) continue;
    const x = i % width;
    const y = Math.floor(i / width);
    const candidates = [
      x > 0 ? i - 1 : -1,
      x < width - 1 ? i + 1 : -1,
      y > 0 ? i - width : -1,
      y < height - 1 ? i + width : -1,
    ];
    for (const j of candidates) if (j >= 0 && isPassable(tiles[j])) neighbors[i].push(j);
  }
  for (const group of portalGroups(board).values()) {
    for (const a of group)
      for (const b of group) if (a !== b && !neighbors[a].includes(b)) neighbors[a].push(b);
  }
  return neighbors;
}

/** Parse a compact text board, used by tests. See `boardToText` for the format. */
export function boardFromText(rows: string[], portals: Record<string, string> = {}): Board {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const tiles: Tile[] = [];
  let horse: Point | null = null;
  rows.forEach((row, y) => {
    if (row.length !== width) throw new Error(`row ${y} has length ${row.length}, expected ${width}`);
    [...row].forEach((ch, x) => {
      if (ch === "H") horse = { x, y };
      const kind = TEXT_TO_KIND[ch];
      if (kind) tiles.push({ kind });
      else if (/[a-z]/.test(ch) && !TEXT_TO_KIND[ch])
        tiles.push({ kind: "portal", portal: portals[ch] ?? ch });
      else throw new Error(`unknown tile '${ch}' at (${x}, ${y})`);
    });
  });
  return { width, height, tiles, horse };
}

/**
 * Text format, one character per tile: `.` grass, `~` water, `H` horse (on grass), `c` cherry, `A` apple,
 * `B` bee. Portals are other lowercase letters; tiles with the same letter are a pair.
 */
export function boardToText(board: Board): string[] {
  const rows: string[] = [];
  const h = horseIndex(board);
  for (let y = 0; y < board.height; y++) {
    let row = "";
    for (let x = 0; x < board.width; x++) {
      const i = y * board.width + x;
      const tile = board.tiles[i];
      row += i === h ? "H" : tile.kind === "portal" ? (tile.portal ?? "?")[0] : KIND_TO_TEXT[tile.kind];
    }
    rows.push(row);
  }
  return rows;
}

const TEXT_TO_KIND: Record<string, TileKind> = {
  ".": "grass",
  H: "grass",
  "~": "water",
  c: "cherry",
  A: "apple",
  B: "bee",
};

const KIND_TO_TEXT: Record<Exclude<TileKind, "portal">, string> = {
  grass: ".",
  water: "~",
  cherry: "c",
  apple: "A",
  bee: "B",
};
