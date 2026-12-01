import { useEffect, useRef, useState } from "preact/hooks";
import type { Board } from "../core/board";
import { formatBreakdown } from "../core/evaluate";
import { blockingIssues, type BoardIssue } from "../core/validate";
import { SolveCancelled, startSolve, type SolveProgress } from "../solver/client";
import type { SolveOutcome } from "../solver/pipeline";

export interface SolveResult {
  board: Board;
  outcome: SolveOutcome;
}

interface Props {
  board: Board;
  issues: BoardIssue[];
  result: SolveResult | null;
  onResult: (r: SolveResult | null) => void;
}

const load = (key: string, fallback: string) => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};
const save = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: fine */
  }
};

export function SolvePanel({ board, issues, result, onResult }: Props) {
  const [walls, setWalls] = useState(() => load("pp.walls", ""));
  const [seconds, setSeconds] = useState(() => load("pp.seconds", "10"));
  const [progress, setProgress] = useState<SolveProgress | null>(null);
  const [solving, setSolving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef<(() => void) | null>(null);

  useEffect(() => () => cancelRef.current?.(), []);

  const wallCount = Number(walls);
  const wallsValid = walls.trim() !== "" && Number.isInteger(wallCount) && wallCount >= 0 && wallCount <= 200;
  const blocking = blockingIssues(issues);
  const warnings = issues.filter((i) => i.severity === "warning");
  const canSolve = wallsValid && blocking.length === 0 && !solving;

  async function solve() {
    const limit = Math.max(1, Math.min(120, Number(seconds) || 10));
    setError(null);
    setProgress(null);
    setSolving(true);
    const handle = startSolve(board, wallCount, { timeLimitSec: limit, onProgress: setProgress });
    cancelRef.current = handle.cancel;
    try {
      onResult({ board, outcome: await handle.promise });
    } catch (e) {
      if (!(e instanceof SolveCancelled)) setError(e instanceof Error ? e.message : String(e));
    } finally {
      cancelRef.current = null;
      setSolving(false);
      setProgress(null);
    }
  }

  const stale = result !== null && result.board !== board;
  const outcome = result?.outcome;

  return (
    <div class="solve-panel">
      <div class="form-row two">
        <label class="field">
          <span>Walls allowed</span>
          <input
            type="number"
            min="0"
            max="200"
            inputMode="numeric"
            placeholder="e.g. 13"
            value={walls}
            onInput={(e) => {
              const v = (e.target as HTMLInputElement).value;
              setWalls(v);
              save("pp.walls", v);
            }}
          />
        </label>
        <label class="field">
          <span>Time limit (s)</span>
          <input
            type="number"
            min="1"
            max="120"
            value={seconds}
            onInput={(e) => {
              const v = (e.target as HTMLInputElement).value;
              setSeconds(v);
              save("pp.seconds", v);
            }}
          />
        </label>
      </div>

      {solving ? (
        <button class="btn btn-primary" onClick={() => cancelRef.current?.()}>
          ✕ Cancel
        </button>
      ) : (
        <button class="btn btn-primary" disabled={!canSolve} onClick={solve}>
          Find the best pen
        </button>
      )}

      {solving && (
        <p class="progress">
          Searching…{" "}
          {progress?.bestScore !== undefined ? `best score ${progress.bestScore} so far` : "no pen yet"}
          {progress?.upperBound !== undefined ? `, at most ${progress.upperBound} possible` : ""}
          {progress ? ` (${progress.seconds.toFixed(1)}s)` : ""}
        </p>
      )}

      {(blocking.length > 0 || !wallsValid || warnings.length > 0) && (
        <ul class="issues">
          {!wallsValid && <li class="issue error">Enter how many walls the puzzle allows.</li>}
          {blocking.map((i) => (
            <li class="issue error" key={i.code + i.message}>
              {i.message}
            </li>
          ))}
          {warnings.map((i) => (
            <li class="issue warning" key={i.code + i.message}>
              {i.message}
            </li>
          ))}
        </ul>
      )}

      {error && <p class="status error">Something went wrong: {error}</p>}

      {outcome && (
        <div class={`result ${stale ? "stale" : ""}`}>
          {stale && <p class="stale-note">The board changed since this result. Solve again to update it.</p>}
          {outcome.kind === "solved" ? (
            <>
              <div class="score-line">
                <span class="score">{outcome.evaluation.breakdown.score}</span>
                <span class={`badge ${outcome.optimal ? "optimal" : "partial"}`}>
                  {outcome.optimal
                    ? "Optimal ✓"
                    : outcome.scoreUpperBound !== null
                      ? `Best found · ≤ ${outcome.scoreUpperBound} possible`
                      : "Best found"}
                </span>
              </div>
              <p class="breakdown">{formatBreakdown(outcome.evaluation.breakdown)}</p>
              <p class="meta">
                {outcome.walls.length} wall{outcome.walls.length === 1 ? "" : "s"} ·{" "}
                {outcome.seconds.toFixed(1)}s
                {outcome.optimal ? "" : " · raise the time limit to keep searching"}
              </p>
              <div class="wall-list" aria-label="Wall positions (x, y), top to bottom">
                {outcome.walls.map((w) => (
                  <span class="wall-chip" key={`${w.x},${w.y}`}>
                    ({w.x}, {w.y})
                  </span>
                ))}
              </div>
            </>
          ) : outcome.kind === "invalid" ? (
            <p class="status error">{outcome.issues.map((i) => i.message).join(" ")}</p>
          ) : (
            <p class="status warning">{outcome.reason}</p>
          )}
        </div>
      )}
    </div>
  );
}
