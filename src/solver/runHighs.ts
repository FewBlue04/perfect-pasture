// Runs a PenModel with a HiGHS instance. Shared by the Web Worker (browser) and the Node tests, so the
// tests exercise the exact code path the app uses.

import type { Highs, HighsCallbackMap } from "highs";
import type { PenModel } from "./model";

/** Report progress at most this often, in seconds. */
const PROGRESS_INTERVAL_SEC = 0.2;
/** Until it finds a feasible pen, HiGHS reports an infinite or huge placeholder primal bound. */
const NO_SOLUTION_BOUND = 1e20;

/** A progress report from HiGHS, in objective units. */
export interface HighsProgress {
  /** Best objective found so far (undefined before the first feasible pen). */
  primal?: number;
  /** Proven upper bound on the objective. */
  dual?: number;
  seconds: number;
}

/** How a HiGHS run ended, as plain data that can cross the worker boundary. */
export interface HighsOutcome {
  status: "optimal" | "time-limit" | "infeasible" | "error";
  /** Raw HiGHS status code, for debugging. */
  code: number;
  /** Solution vector when a feasible pen was found, else null. */
  colValue: number[] | null;
  dualBound: number | null;
  seconds: number;
}

/** Solves `model` with HiGHS, synchronously, within `timeLimitSec`. Always disposes the HiGHS model. */
export function runPenModel(
  highs: Highs,
  model: PenModel,
  timeLimitSec: number,
  onProgress?: (p: HighsProgress) => void,
): HighsOutcome {
  const C = highs.constants;
  const m = highs.createModel();
  try {
    m.passModel({
      numCols: model.numCols,
      numRows: model.numRows,
      sense: C.objectiveSense.maximize,
      colCost: model.colCost,
      colLower: model.colLower,
      colUpper: model.colUpper,
      rowLower: model.rowLower.map((v) => (Number.isFinite(v) ? v : -highs.infinity)),
      rowUpper: model.rowUpper.map((v) => (Number.isFinite(v) ? v : highs.infinity)),
      matrix: model.matrix,
      integrality: model.integrality,
    });
    m.options.set({
      output_flag: false,
      time_limit: Math.max(0.1, timeLimitSec),
      // Scores are integers and the wall penalty totals < 0.5, so a gap below 0.5 already proves the best
      // score. Stopping there saves time; redundant walls are pruned afterwards.
      mip_rel_gap: 0,
      mip_abs_gap: 0.49,
    });

    let lastReport = -Infinity;
    const callbacks: HighsCallbackMap | undefined = onProgress
      ? {
          [C.callbackType.mipLogging]: (event) => {
            const seconds = event.data.running_time ?? 0;
            if (seconds - lastReport < PROGRESS_INTERVAL_SEC) return undefined;
            lastReport = seconds;
            const primal = event.data.mip_primal_bound;
            onProgress({
              primal:
                primal !== undefined && Number.isFinite(primal) && Math.abs(primal) < NO_SOLUTION_BOUND
                  ? primal
                  : undefined,
              dual: event.data.mip_dual_bound,
              seconds,
            });
            return undefined;
          },
        }
      : undefined;

    const { modelStatus } = m.run(callbacks);
    const seconds = m.getRunTime();
    const S = C.modelStatus;

    if (modelStatus === S.infeasible) {
      return {
        status: "infeasible",
        code: modelStatus,
        colValue: null,
        dualBound: null,
        seconds,
      };
    }
    const status =
      modelStatus === S.optimal ? "optimal" : modelStatus === S.timeLimit ? "time-limit" : "error";
    if (status === "error") {
      return { status, code: modelStatus, colValue: null, dualBound: null, seconds };
    }

    // On a time limit HiGHS may or may not have found a feasible pen yet.
    const primalStatus = Number(m.info.get("primal_solution_status"));
    const hasSolution = status === "optimal" || primalStatus === C.solutionStatus.feasible;
    const dual = Number(m.info.get("mip_dual_bound"));
    return {
      status,
      code: modelStatus,
      colValue: hasSolution ? Array.from(m.getSolution().colValue) : null,
      dualBound: Number.isFinite(dual) ? dual : null,
      seconds,
    };
  } finally {
    m.dispose();
  }
}
