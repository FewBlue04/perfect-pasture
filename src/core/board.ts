// The board model shared by the recognizer, editor, solver, and renderer.

export type TileKind = "grass" | "water" | "cherry" | "apple" | "bee" | "portal";

/** One tile. The horse is not a tile kind: it stands on grass (see `Board.horse`). */
export interface Tile {
  kind: TileKind;
  /** Portal color id. Two portal tiles with the same color form a teleport pair. */
  portal?: string;
}

/** A tile position: column x, row y, from the top-left. */
export interface Point {
  x: number;
  y: number;
}

/** A puzzle board. Boards are treated as immutable: edits return a new board. */
export interface Board {
  width: number;
  height: number;
  /** Row-major: the tile at (x, y) is tiles[y * width + x]. */
  tiles: Tile[];
  /** The horse stands on a grass tile. Null when no horse has been found or placed. */
  horse: Point | null;
  /**
   * For boards read from a screenshot: the screenshot grid cell that tile (0, 0) corresponds to. Starts at
   * (0, 0) and shifts when rows or columns are added or removed on the top or left, keeping the comparison
   * overlay aligned.
   */
  origin?: Point;
}

/**
 * Largest board side, in tiles, that the app handles: the screenshot reader looks for grids up to this size
 * and the editor resizes up to it. Real puzzles so far are at most 29×29.
 */
export const MAX_BOARD_SIZE = 45;

/** Index into `tiles` of the tile at `p`. */
export const indexOf = (board: Board, p: Point): number => p.y * board.width + p.x;

/** Position of the tile at index `i`. */
export const pointOf = (board: Board, i: number): Point => ({
  x: i % board.width,
  y: Math.floor(i / board.width),
});

/** True if `p` lies on the board. */
export const inBounds = (board: Board, p: Point): boolean =>
  p.x >= 0 && p.y >= 0 && p.x < board.width && p.y < board.height;

/** True for tiles on the outer ring: a horse that reaches one escapes. */
export const isEdge = (board: Board, i: number): boolean => {
  const { x, y } = pointOf(board, i);
  return x === 0 || y === 0 || x === board.width - 1 || y === board.height - 1;
};

/** Index of the horse's tile, or −1 if there is no horse. */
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

/** Parses a compact text board (format: see `boardToFixture`). Portal letters map through `portals`. */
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
      else if (/[a-z]/.test(ch)) tiles.push({ kind: "portal", portal: portals[ch] ?? ch });
      else throw new Error(`unknown tile '${ch}' at (${x}, ${y})`);
    });
  });
  return { width, height, tiles, horse };
}

/** A board as text rows plus a legend mapping portal letters to color ids. Used for fixtures and export. */
export interface BoardFixture {
  rows: string[];
  portals: Record<string, string>;
}

const PORTAL_LETTERS = "abdefghijklmnopqrstuvwxyz"; // every lowercase letter except c (cherry)

/**
 * Text format, one character per tile: `.` grass, `~` water, `H` horse (on grass), `c` cherry, `A` apple,
 * `B` bee. Portals are other lowercase letters; tiles with the same letter are a pair, and the legend maps
 * each letter to its color id.
 */
export function boardToFixture(board: Board): BoardFixture {
  // A portal id that is already a usable single letter keeps it; others get the next free letter.
  const letterFor = new Map<string, string>();
  const taken = new Set<string>();
  const ids = [...portalGroups(board).keys()];
  for (const id of ids) {
    if (id.length === 1 && PORTAL_LETTERS.includes(id)) {
      letterFor.set(id, id);
      taken.add(id);
    }
  }
  for (const id of ids) {
    if (letterFor.has(id)) continue;
    const letter = [...PORTAL_LETTERS].find((l) => !taken.has(l));
    if (!letter) throw new Error("too many portal colors to write as text");
    letterFor.set(id, letter);
    taken.add(letter);
  }

  const h = horseIndex(board);
  const rows: string[] = [];
  for (let y = 0; y < board.height; y++) {
    let row = "";
    for (let x = 0; x < board.width; x++) {
      const i = y * board.width + x;
      const tile = board.tiles[i];
      if (i === h) row += "H";
      else if (tile.kind === "portal") row += letterFor.get(tile.portal ?? "") ?? "?";
      else row += KIND_TO_TEXT[tile.kind];
    }
    rows.push(row);
  }
  const portals: Record<string, string> = {};
  for (const [id, letter] of letterFor) portals[letter] = id;
  return { rows, portals };
}

/** Just the text rows of `boardToFixture` (portal letters without the legend). */
export const boardToText = (board: Board): string[] => boardToFixture(board).rows;

/** Inverse of `boardToFixture`. */
export const boardFromFixture = (fixture: BoardFixture): Board =>
  boardFromText(fixture.rows, fixture.portals);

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
