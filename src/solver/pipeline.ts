// Everything around the MIP solve that doesn't depend on where HiGHS runs: validate the board, build the
// model, then decode, prune, and independently verify the answer.

import type { Board, Point } from "../core/board";
import { evaluate, type Evaluation } from "../core/evaluate";
import { countOf } from "../core/format";
import { blockingIssues, validateBoard, type BoardIssue } from "../core/validate";
import { buildPenModel, decodeWalls, scoreUpperBound, type PenModel } from "./model";
import type { HighsOutcome } from "./runHighs";

/** A model ready to solve, or why the board can't be solved. */
export type Prepared =
  | { kind: "model"; model: PenModel }
  | { kind: "invalid"; issues: BoardIssue[] }
  | { kind: "impossible"; reason: string };

/** The end result of a solve, as shown to the user. */
export type SolveOutcome =
  | {
      kind: "solved";
      walls: Point[];
      evaluation: Evaluation;
      /** True when the score is proven to be the best possible. */
      optimal: boolean;
      /** Proven ceiling on the best possible score (equals the score when optimal). */
      scoreUpperBound: number | null;
      seconds: number;
    }
  | { kind: "invalid"; issues: BoardIssue[] }
  | { kind: "impossible"; reason: string }
  | { kind: "no-solution"; reason: string; seconds: number };

/** A solve that produced a pen. */
export type SolvedOutcome = Extract<SolveOutcome, { kind: "solved" }>;

/** Validates the board and builds its model. */
export function prepareSolve(board: Board, maxWalls: number): Prepared {
  const issues = blockingIssues(validateBoard(board));
  if (issues.length) return { kind: "invalid", issues };
  return buildPenModel(board, maxWalls);
}

/**
 * Turns a HiGHS outcome into the user-facing result: decodes and prunes the walls, then re-checks the pen
 * with an independent flood fill. Throws if the pen leaks, which would be a bug.
 */
export function finishSolve(board: Board, model: PenModel, outcome: HighsOutcome): SolveOutcome {
  const { seconds } = outcome;
  if (outcome.status === "infeasible") {
    return {
      kind: "impossible",
      reason: `The horse can't be fenced in with ${countOf(model.maxWalls, "wall")}.`,
    };
  }
  if (outcome.status === "error") throw new Error(`HiGHS stopped with status ${outcome.code}`);
  if (!outcome.colValue) {
    return { kind: "no-solution", reason: "The time limit ran out before any pen was found.", seconds };
  }

  const walls = pruneWalls(board, decodeWalls(board, model, outcome.colValue));
  const evaluation = evaluate(board, walls);
  if (evaluation.escapes) {
    // The model guarantees closure, so this would be a bug. Refuse to show a pen that leaks.
    throw new Error("internal error: the solver's pen lets the horse escape");
  }

  const optimal = outcome.status === "optimal";
  const bound = outcome.dualBound === null ? null : scoreUpperBound(model, outcome.dualBound);
  return {
    kind: "solved",
    walls,
    evaluation,
    optimal,
    scoreUpperBound: optimal ? evaluation.breakdown.score : bound,
    seconds,
  };
}

/**
 * Removes walls that don't matter: a wall is dropped if the horse is still enclosed without it and the
 * score doesn't go down. Walls come back sorted in reading order (top to bottom, left to right).
 */
export function pruneWalls(board: Board, walls: Point[]): Point[] {
  let kept = [...walls].sort((a, b) => a.y - b.y || a.x - b.x);
  const base = evaluate(board, kept);
  if (base.escapes) return kept;
  let score = base.breakdown.score;
  for (const wall of [...kept]) {
    const without = kept.filter((w) => w !== wall);
    const e = evaluate(board, without);
    if (!e.escapes && e.breakdown.score >= score) {
      kept = without;
      score = e.breakdown.score;
    }
  }
  return kept;
}

/** Score implied by a solver objective value (objective = score − walls·ε, with walls·ε < 1/2). */
export const scoreFromObjective = (objective: number): number => Math.round(objective);
