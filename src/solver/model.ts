// Builds the mixed-integer program for "best pen with at most k walls" as plain arrays (HiGHS ModelData
// shape, CSR matrix). Pure and synchronous so it can be unit-tested without a solver.
//
// Variables, for every tile v the horse could reach if there were no walls:
//   r_v ∈ {0,1}  v is inside the pen          (no variable on edge tiles: they can never be inside)
//   w_v ∈ {0,1}  a wall is built on v         (only on empty grass)
//   f_uv ≥ 0     flow on arc u→v, used to prove the pen is one connected region around the horse
//
// Constraints:
//   r_horse = 1
//   r_v + w_v ≤ 1                         a wall tile is not part of the pen
//   r_u ≤ r_v + w_v   for every move u→v  the pen is closed: from inside, every move leads inside or
//                                         into a wall (moves include portal jumps)
//   Σ w_v ≤ k                             wall budget
//   flow: the horse sends one unit to every other pen tile, only along arcs between pen tiles. Without
//   this, a sealed-off pocket the horse can't reach could be counted as part of the pen.
//
// Objective: maximize Σ value(v)·r_v − ε·Σ w_v. The small wall penalty ε = 1/(2(k+1)) never outweighs a
// single point (scores are integers and at most k walls cost < 1/2), so the best score is unchanged; among
// equally good pens it prefers fewer walls.

import { buildNeighbors, canWall, horseIndex, isEdge, pointOf, type Board, type Point } from "../core/board";
import { tileValue } from "../core/scoring";

/** The MILP in the shape HiGHS's `passModel` expects, plus what's needed to decode a solution. */
export interface PenModel {
  numCols: number;
  numRows: number;
  colCost: number[];
  colLower: number[];
  colUpper: number[];
  /** 1 = integer (binaries are integers with bounds [0, 1]), 0 = continuous. */
  integrality: (0 | 1)[];
  rowLower: number[];
  rowUpper: number[];
  matrix: {
    format: "csr";
    numRows: number;
    numCols: number;
    starts: number[];
    indices: number[];
    values: number[];
  };
  /** Columns of wall variables and the tile each one stands for. */
  wallCols: { col: number; tile: number }[];
  /** ε, the per-wall penalty in the objective. */
  wallPenalty: number;
  maxWalls: number;
}

/** A model, or the reason none is needed because no pen is possible. */
export type BuildResult =
  | { kind: "model"; model: PenModel }
  /** The horse touches an edge tile that can't be walled (or is on one), so no pen is possible. */
  | { kind: "impossible"; reason: string };

const INF = Number.POSITIVE_INFINITY;

/** Builds the MILP for the best pen on `board` with at most `maxWalls` walls (see the header comment). */
export function buildPenModel(board: Board, maxWalls: number): BuildResult {
  if (!Number.isInteger(maxWalls) || maxWalls < 0) throw new Error(`invalid wall limit: ${maxWalls}`);
  const horse = horseIndex(board);
  if (horse < 0) throw new Error("board has no horse");
  if (isEdge(board, horse))
    return { kind: "impossible", reason: "The horse starts on the edge of the board." };

  const neighbors = buildNeighbors(board);

  // Tiles reachable from the horse when no walls are placed. Nothing else can matter.
  const reach: number[] = [horse];
  const inReach = new Set([horse]);
  for (let q = 0; q < reach.length; q++) {
    for (const j of neighbors[reach[q]]) {
      if (inReach.has(j)) continue;
      inReach.add(j);
      reach.push(j);
    }
  }

  const colCost: number[] = [];
  const colLower: number[] = [];
  const colUpper: number[] = [];
  const integrality: (0 | 1)[] = [];
  const addCol = (cost: number, lower: number, upper: number, integer: boolean) => {
    colCost.push(cost);
    colLower.push(lower);
    colUpper.push(upper);
    integrality.push(integer ? 1 : 0);
    return colCost.length - 1;
  };

  const wallPenalty = 1 / (2 * (maxWalls + 1));
  const penCol = new Map<number, number>();
  const wallCol = new Map<number, number>();
  for (const v of reach) {
    if (!isEdge(board, v)) penCol.set(v, addCol(tileValue(board.tiles[v]), v === horse ? 1 : 0, 1, true));
    if (canWall(board, v)) wallCol.set(v, addCol(-wallPenalty, 0, 1, true));
  }

  const rows: { lower: number; upper: number; terms: [number, number][] }[] = [];
  const addRow = (lower: number, upper: number, terms: [number, number][]) =>
    rows.push({ lower, upper, terms });

  // A wall tile is not part of the pen.
  for (const [v, r] of penCol) {
    const w = wallCol.get(v);
    if (w !== undefined)
      addRow(-INF, 1, [
        [r, 1],
        [w, 1],
      ]);
  }

  // Closure: r_u ≤ r_v + w_v for every move u → v.
  for (const [u, ru] of penCol) {
    for (const v of neighbors[u]) {
      const rv = penCol.get(v);
      const wv = wallCol.get(v);
      if (rv === undefined && wv === undefined) {
        // u touches an edge tile that can't be walled, so u can never be inside the pen.
        colUpper[ru] = 0;
        continue;
      }
      const terms: [number, number][] = [[ru, 1]];
      if (rv !== undefined) terms.push([rv, -1]);
      if (wv !== undefined) terms.push([wv, -1]);
      addRow(-INF, 0, terms);
    }
  }
  if (colUpper[penCol.get(horse)!] === 0) {
    return { kind: "impossible", reason: "The horse is next to an edge tile that can't be walled off." };
  }

  // Wall budget.
  if (wallCol.size > 0)
    addRow(
      -INF,
      maxWalls,
      [...wallCol.values()].map((w): [number, number] => [w, 1]),
    );

  // Connectivity via single-commodity flow on arcs between candidate pen tiles.
  // An arc never needs to carry more than one unit per other pen tile, so that is the capacity (big-M).
  const bigM = Math.max(1, penCol.size - 1);
  const balance = new Map<number, [number, number][]>(); // pen tile -> (inflow − outflow) terms
  for (const v of penCol.keys()) balance.set(v, []);
  for (const [u, ru] of penCol) {
    for (const v of neighbors[u]) {
      const rv = penCol.get(v);
      if (rv === undefined) continue;
      const f = addCol(0, 0, bigM, false);
      addRow(-INF, 0, [
        [f, 1],
        [ru, -bigM],
      ]);
      addRow(-INF, 0, [
        [f, 1],
        [rv, -bigM],
      ]);
      balance.get(v)!.push([f, 1]);
      balance.get(u)!.push([f, -1]);
    }
  }
  for (const [v, terms] of balance) {
    if (v === horse) {
      // The horse supplies one unit per other pen tile: inflow − outflow + Σ_{v≠horse} r_v = 0.
      for (const [t, rt] of penCol) if (t !== horse) terms.push([rt, 1]);
    } else {
      terms.push([penCol.get(v)!, -1]); // every other pen tile keeps one unit: inflow − outflow − r_v = 0
    }
    addRow(0, 0, terms);
  }

  // Assemble CSR.
  const starts = [0];
  const indices: number[] = [];
  const values: number[] = [];
  for (const row of rows) {
    for (const [c, a] of row.terms) {
      indices.push(c);
      values.push(a);
    }
    starts.push(indices.length);
  }

  return {
    kind: "model",
    model: {
      numCols: colCost.length,
      numRows: rows.length,
      colCost,
      colLower,
      colUpper,
      integrality,
      rowLower: rows.map((r) => r.lower),
      rowUpper: rows.map((r) => r.upper),
      matrix: { format: "csr", numRows: rows.length, numCols: colCost.length, starts, indices, values },
      wallCols: [...wallCol].map(([tile, col]) => ({ col, tile })),
      wallPenalty,
      maxWalls,
    },
  };
}

/** Wall positions chosen in a solution vector. */
export function decodeWalls(board: Board, model: PenModel, colValue: ArrayLike<number>): Point[] {
  return model.wallCols.filter(({ col }) => colValue[col] > 0.5).map(({ tile }) => pointOf(board, tile));
}

/**
 * Upper bound on the achievable score given the solver's objective bound. Any solution's objective is
 * its score minus at most k·ε, so score ≤ bound + k·ε; scores are integers.
 */
export function scoreUpperBound(model: PenModel, objectiveBound: number): number {
  return Math.floor(objectiveBound + model.maxWalls * model.wallPenalty + 1e-6);
}
