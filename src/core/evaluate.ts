// Plays a set of walls out on a board and scores the pen: the ground truth that every solver answer is
// checked against.
import {
  buildNeighbors,
  canWall,
  horseIndex,
  indexOf,
  inBounds,
  isEdge,
  type Board,
  type Point,
} from "./board";
import { isItem, tileValue, type Item } from "./scoring";

/** A pen's score and what it is made of. */
export interface ScoreBreakdown {
  /** Enclosed tiles, including item and portal tiles. */
  tiles: number;
  items: Record<Item, number>;
  /** tiles + Σ items × bonus */
  score: number;
}

/** The result of playing a set of walls out on a board. */
export interface Evaluation {
  /** True if the horse can reach the edge of the grid (the pen doesn't count). */
  escapes: boolean;
  /** Tile indices the horse can reach. When it escapes, this is everything it reached before the edge. */
  reachable: Set<number>;
  breakdown: ScoreBreakdown;
}

/**
 * Plays the walls out on the board: flood-fills from the horse (4 directions, through portal pairs, never
 * through water or walls) and scores the reachable region. This is the ground truth the solver is checked
 * against.
 */
export function evaluate(board: Board, walls: Point[]): Evaluation {
  const start = horseIndex(board);
  if (start < 0) throw new Error("board has no horse");

  const wallSet = new Set(walls.map((w) => indexOf(board, w)));
  const neighbors = buildNeighbors(board);
  const reachable = new Set<number>();
  let escapes = false;

  if (!wallSet.has(start)) {
    reachable.add(start);
    const queue = [start];
    while (queue.length) {
      const i = queue.pop()!;
      if (isEdge(board, i)) escapes = true;
      for (const j of neighbors[i]) {
        if (wallSet.has(j) || reachable.has(j)) continue;
        reachable.add(j);
        queue.push(j);
      }
    }
  }

  return { escapes, reachable, breakdown: scoreRegion(board, reachable) };
}

/** Scores a set of tiles as a pen. */
function scoreRegion(board: Board, region: Iterable<number>): ScoreBreakdown {
  const items: Record<Item, number> = { cherry: 0, apple: 0, bee: 0 };
  let tiles = 0;
  let score = 0;
  for (const i of region) {
    const tile = board.tiles[i];
    tiles++;
    score += tileValue(tile);
    if (isItem(tile.kind)) items[tile.kind]++;
  }
  return { tiles, items, score };
}

/** Problems with a proposed wall placement, independent of whether it encloses the horse. */
export function wallPlacementErrors(board: Board, walls: Point[], maxWalls: number): string[] {
  const errors: string[] = [];
  if (walls.length > maxWalls) errors.push(`uses ${walls.length} walls, limit is ${maxWalls}`);
  const seen = new Set<number>();
  for (const w of walls) {
    if (!inBounds(board, w)) {
      errors.push(`wall (${w.x}, ${w.y}) is off the board`);
      continue;
    }
    const i = indexOf(board, w);
    if (seen.has(i)) errors.push(`wall (${w.x}, ${w.y}) is placed twice`);
    seen.add(i);
    if (!canWall(board, i)) errors.push(`wall (${w.x}, ${w.y}) is not on empty grass`);
  }
  return errors;
}
