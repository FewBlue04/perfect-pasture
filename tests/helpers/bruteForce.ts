// Independent referee for small boards: tries every set of at most k walls and keeps the best score.
// Shares only `evaluate` with the solver, not the model.
import { buildNeighbors, canWall, horseIndex, pointOf, type Board, type Point } from "../../src/core/board";
import { evaluate } from "../../src/core/evaluate";

/** The best enclosed score with at most `maxWalls` walls, and walls achieving it; null if none encloses. */
export function bruteForceBest(board: Board, maxWalls: number): { score: number; walls: Point[] } | null {
  // Only walls the horse could ever touch can matter.
  const neighbors = buildNeighbors(board);
  const start = horseIndex(board);
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    for (const j of neighbors[queue.pop()!]) {
      if (seen.has(j)) continue;
      seen.add(j);
      queue.push(j);
    }
  }
  const candidates = [...seen].filter((i) => canWall(board, i)).map((i) => pointOf(board, i));

  let best: { score: number; walls: Point[] } | null = null;
  const chosen: Point[] = [];
  const visit = (from: number) => {
    const e = evaluate(board, chosen);
    if (!e.escapes && (best === null || e.breakdown.score > best.score)) {
      best = { score: e.breakdown.score, walls: [...chosen] };
    }
    if (chosen.length === maxWalls) return;
    for (let i = from; i < candidates.length; i++) {
      chosen.push(candidates[i]);
      visit(i + 1);
      chosen.pop();
    }
  };
  visit(0);
  return best;
}
