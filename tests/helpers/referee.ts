// Checks a proposed wall placement against the game's rules. Used to vet every solver answer in the tests.
import { canWall, inBounds, indexOf, type Board, type Point } from "../../src/core/board";

/** Problems with a wall placement, independent of whether it encloses the horse. Empty when legal. */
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
