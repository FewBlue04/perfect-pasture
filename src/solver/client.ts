// Main-thread API: solve a board in a Web Worker, with progress and cancellation.
import type { Board } from "../core/board";
import { finishSolve, prepareSolve, scoreFromObjective, type SolveOutcome } from "./pipeline";
import { scoreUpperBound } from "./model";
import type { WorkerMessage, WorkerRequest } from "./highs.worker";

/** Live progress from a running solve, in score units. */
export interface SolveProgress {
  /** Best score found so far, if any. */
  bestScore?: number;
  /** Proven ceiling on the best possible score. */
  upperBound?: number;
  seconds: number;
}

/** A running solve. */
export interface SolveHandle {
  promise: Promise<SolveOutcome>;
  /** Stops the solve. The promise then rejects with a SolveCancelled error. */
  cancel: () => void;
}

/** Rejection reason when the user cancels a solve. */
export class SolveCancelled extends Error {
  constructor() {
    super("Solve cancelled");
  }
}

/**
 * Validates the board and, if it can be solved, starts HiGHS in a new Web Worker. Boards that are invalid or
 * impossible resolve immediately without a worker.
 */
export function startSolve(
  board: Board,
  maxWalls: number,
  opts: { timeLimitSec: number; onProgress?: (p: SolveProgress) => void },
): SolveHandle {
  const prepared = prepareSolve(board, maxWalls);
  if (prepared.kind !== "model") return { promise: Promise.resolve(prepared), cancel: () => {} };
  const { model } = prepared;

  const worker = new Worker(new URL("./highs.worker.ts", import.meta.url), { type: "module" });
  let settle: { reject: (e: Error) => void } | null = null;
  const stop = () => worker.terminate();

  const promise = new Promise<SolveOutcome>((resolve, reject) => {
    settle = { reject };
    worker.onmessage = (ev: MessageEvent<WorkerMessage>) => {
      const msg = ev.data;
      if (msg.type === "progress") {
        const { primal, dual, seconds } = msg.progress;
        opts.onProgress?.({
          bestScore: primal === undefined ? undefined : scoreFromObjective(primal),
          upperBound: dual === undefined || !Number.isFinite(dual) ? undefined : scoreUpperBound(model, dual),
          seconds,
        });
        return;
      }
      stop();
      if (msg.type === "error") reject(new Error(msg.message));
      else {
        try {
          resolve(finishSolve(board, model, msg.outcome));
        } catch (e) {
          reject(e);
        }
      }
    };
    worker.onerror = (ev) => {
      stop();
      reject(new Error(ev.message || "The solver worker crashed."));
    };
    worker.postMessage({ model, timeLimitSec: opts.timeLimitSec } satisfies WorkerRequest);
  });

  return {
    promise,
    cancel: () => {
      stop();
      settle?.reject(new SolveCancelled());
    },
  };
}
