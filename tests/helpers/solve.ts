// Solves in-process with the same model, runner, and pipeline the app's Web Worker uses.
import highsLoader, { type Highs } from "highs";
import type { Board } from "../../src/core/board";
import { finishSolve, prepareSolve, type SolveOutcome } from "../../src/solver/pipeline";
import { runPenModel } from "../../src/solver/runHighs";

let highs: Promise<Highs> | null = null;

/** Validates, models and solves a board exactly as the app does, with HiGHS loaded once per test file. */
export async function solveBoard(board: Board, maxWalls: number, timeLimitSec = 30): Promise<SolveOutcome> {
  const prepared = prepareSolve(board, maxWalls);
  if (prepared.kind !== "model") return prepared;
  highs ??= highsLoader();
  return finishSolve(board, prepared.model, runPenModel(await highs, prepared.model, timeLimitSec));
}
