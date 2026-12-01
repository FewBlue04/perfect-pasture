// The check screen's solve card: readiness checklist, wall limit, solve/cancel and progress.
import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { portalGroups, type Board } from "../core/board";
import { countOf } from "../core/format";
import { blockingIssues, type BoardIssue } from "../core/validate";
import { SolveCancelled, startSolve, type SolveProgress } from "../solver/client";
import type { SolvedOutcome } from "../solver/pipeline";

interface Props {
  board: Board;
  issues: BoardIssue[];
  uncertainCount: number;
  onSolved: (outcome: SolvedOutcome, maxWalls: number) => void;
}

/** Largest wall count the input accepts. */
const MAX_WALLS = 200;
/** Solver time limit in seconds: default and allowed range. */
const DEFAULT_TIME_LIMIT = 10;
const MIN_TIME_LIMIT = 1;
const MAX_TIME_LIMIT = 120;
/** localStorage keys: the last wall count and time limit are remembered between visits. */
const WALLS_KEY = "pp.walls";
const TIME_LIMIT_KEY = "pp.seconds";

/** The time limit to use for whatever is typed in the field (blank or invalid → the default). */
const clampTimeLimit = (value: string) =>
  Math.max(MIN_TIME_LIMIT, Math.min(MAX_TIME_LIMIT, Number(value) || DEFAULT_TIME_LIMIT));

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

/** Collects the wall limit and runs the solver. Calls `onSolved` when a pen is found. */
export function SolveCard({ board, issues, uncertainCount, onSolved }: Props) {
  const [walls, setWalls] = useState(() => load(WALLS_KEY, ""));
  const [seconds, setSeconds] = useState(() => load(TIME_LIMIT_KEY, String(DEFAULT_TIME_LIMIT)));
  const [editingTime, setEditingTime] = useState(false);
  const [progress, setProgress] = useState<SolveProgress | null>(null);
  const [solving, setSolving] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "warning"; text: string } | null>(null);
  const cancelRef = useRef<(() => void) | null>(null);

  useEffect(() => () => cancelRef.current?.(), []);
  useEffect(() => setMessage(null), [board]);

  const wallCount = Number(walls);
  const wallsValid =
    walls.trim() !== "" && Number.isInteger(wallCount) && wallCount >= 0 && wallCount <= MAX_WALLS;
  const blocking = blockingIssues(issues);
  const pairs = [...portalGroups(board).values()].filter((g) => g.length === 2).length;
  const canSolve = wallsValid && blocking.length === 0 && !solving;

  async function solve() {
    if (!canSolve) return;
    const limit = clampTimeLimit(seconds);
    setMessage(null);
    setProgress(null);
    setSolving(true);
    const handle = startSolve(board, wallCount, { timeLimitSec: limit, onProgress: setProgress });
    cancelRef.current = handle.cancel;
    try {
      const outcome = await handle.promise;
      if (outcome.kind === "solved") onSolved(outcome, wallCount);
      else if (outcome.kind === "invalid")
        setMessage({ tone: "error", text: outcome.issues.map((i) => i.message).join(" ") });
      else setMessage({ tone: "warning", text: outcome.reason });
    } catch (e) {
      if (!(e instanceof SolveCancelled)) {
        setMessage({
          tone: "error",
          text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`,
        });
      }
    } finally {
      cancelRef.current = null;
      setSolving(false);
      setProgress(null);
    }
  }

  return (
    <aside class="card side-card solve-card">
      <h2 class="title">{blocking.length ? "Before you solve" : "Ready to solve"}</h2>
      <ul class="checklist">
        {board.horse && <Check ok>Horse found</Check>}
        {pairs > 0 && <Check ok>{countOf(pairs, "portal pair")} matched</Check>}
        {uncertainCount === 0 ? (
          <Check ok>No tiles flagged for review</Check>
        ) : (
          <Check tone="warning">{countOf(uncertainCount, "tile")} flagged for review</Check>
        )}
        {blocking.map((i) => (
          <Check tone="error" key={i.code + i.message}>
            {i.message}
          </Check>
        ))}
      </ul>

      <label for="walls" class="field-label">
        Walls allowed
      </label>
      <input
        id="walls"
        class="walls-input"
        type="number"
        min="0"
        max={MAX_WALLS}
        inputMode="numeric"
        placeholder="e.g. 13"
        value={walls}
        onInput={(e) => {
          const v = (e.target as HTMLInputElement).value;
          setWalls(v);
          save(WALLS_KEY, v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") solve();
        }}
      />
      <p class="hint">The puzzle shows this under the board.</p>

      {solving ? (
        <>
          <button class="btn btn-primary btn-large" onClick={() => cancelRef.current?.()}>
            Cancel
          </button>
          <p class="progress" role="status">
            <span class="spinner" aria-hidden="true" />
            {progress?.bestScore !== undefined ? `Best so far: ${progress.bestScore}` : "Searching…"}
            {progress?.upperBound !== undefined ? ` · at most ${progress.upperBound} possible` : ""}
          </p>
        </>
      ) : (
        <button class="btn btn-primary btn-large" disabled={!canSolve} onClick={solve}>
          Find the best pen
        </button>
      )}

      {message && (
        <p class={`notice ${message.tone}`} role="alert">
          {message.text}
        </p>
      )}

      <p class="hint time-limit">
        {editingTime ? (
          <label class="inline-field">
            Time limit
            <input
              type="number"
              min={MIN_TIME_LIMIT}
              max={MAX_TIME_LIMIT}
              value={seconds}
              onInput={(e) => {
                const v = (e.target as HTMLInputElement).value;
                setSeconds(v);
                save(TIME_LIMIT_KEY, v);
              }}
              onBlur={() => setEditingTime(false)}
            />
            s
          </label>
        ) : (
          <>
            Time limit {clampTimeLimit(seconds)} s ·{" "}
            <button class="link-button" onClick={() => setEditingTime(true)}>
              change
            </button>
          </>
        )}
      </p>
    </aside>
  );
}

/** One line of the readiness checklist. */
function Check({
  ok,
  tone,
  children,
}: {
  ok?: boolean;
  tone?: "warning" | "error";
  children: ComponentChildren;
}) {
  const t = ok ? "ok" : (tone ?? "ok");
  return (
    <li class={`check ${t}`}>
      <span class="check-mark" aria-hidden="true">
        {t === "ok" ? "✓" : "!"}
      </span>
      <span>{children}</span>
    </li>
  );
}
