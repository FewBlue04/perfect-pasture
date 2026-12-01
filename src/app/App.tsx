// The app shell: the three screens (upload, check the board, solved), the top bar and the footer credit.
import { useCallback, useMemo, useState } from "preact/hooks";
import type { Board } from "../core/board";
import { countOf } from "../core/format";
import { validateBoard } from "../core/validate";
import { Editor } from "../editor/Editor";
import { blankBoard, startHistory, type History } from "../editor/state";
import { StaticBoard } from "../render/StaticBoard";
import { SpriteIcon } from "../render/SpriteIcon";
import { BOARD_COLORS } from "../render/sprites";
import type { SolvedOutcome } from "../solver/pipeline";
import { Landing } from "../ui/Landing";
import { Legend } from "../ui/Legend";
import { ResultCard } from "../ui/ResultCard";
import { SolveCard } from "../ui/SolveCard";
import { recognizeScreenshot, type Recognized } from "./readScreenshot";

type Stage = "upload" | "check" | "solved";

/** Root component. Holds the board, its undo history, the screenshot and the result. */
export function App() {
  const [stage, setStage] = useState<Stage>("upload");
  const [history, setHistory] = useState<History | null>(null);
  const [screenshot, setScreenshot] = useState<Recognized | null>(null);
  const [result, setResult] = useState<{ board: Board; outcome: SolvedOutcome; maxWalls: number } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uncertainDismissed, setUncertainDismissed] = useState(false);

  const onImage = useCallback(async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const recognized = await recognizeScreenshot(file);
      setScreenshot((prev) => {
        if (prev) URL.revokeObjectURL(prev.image.src);
        return recognized;
      });
      setHistory(startHistory(recognized.board));
      setResult(null);
      setUncertainDismissed(false);
      setStage("check");
    } catch (e) {
      setError(e instanceof Error ? e.message : "That screenshot couldn't be read.");
    } finally {
      setBusy(false);
    }
  }, []);

  const onBlank = useCallback(() => {
    setScreenshot(null);
    setHistory(startHistory(blankBoard(13, 13)));
    setResult(null);
    setError(null);
    setStage("check");
  }, []);

  const startOver = () => {
    setStage("upload");
    setError(null);
  };

  const board = history?.board ?? null;
  const issues = useMemo(() => (board ? validateBoard(board) : []), [board]);

  // A flagged tile stops being flagged once the user changes it.
  const uncertain =
    screenshot && board && !uncertainDismissed
      ? screenshot.uncertain.filter((p) => {
          const o = screenshot.board.origin ?? { x: 0, y: 0 };
          const now = board.origin ?? { x: 0, y: 0 };
          const x = p.x + o.x - now.x;
          const y = p.y + o.y - now.y;
          if (x < 0 || y < 0 || x >= board.width || y >= board.height) return false;
          const before = screenshot.board.tiles[p.y * screenshot.board.width + p.x];
          const after = board.tiles[y * board.width + x];
          return before.kind === after.kind && before.portal === after.portal;
        })
      : [];

  const solution = result?.outcome
    ? { walls: result.outcome.walls, pen: result.outcome.evaluation.reachable }
    : null;

  return (
    <div class="page">
      <header class="topbar">
        <button class="brand" onClick={startOver} aria-label="Perfect Pasture, start over">
          <SpriteIcon name="horse" size={40} background={BOARD_COLORS.grassLight} />
          <span class="brand-name">Perfect Pasture</span>
        </button>
        {stage !== "upload" && <Stepper stage={stage} />}
        {stage === "upload" ? (
          <a class="topbar-link" href="https://github.com/FewBlue04/perfect-pasture">
            GitHub
          </a>
        ) : (
          <button class="link-button topbar-link" onClick={startOver}>
            New screenshot
          </button>
        )}
      </header>

      <main>
        {stage === "upload" || !history || !board ? (
          <Landing onImage={onImage} onBlank={onBlank} busy={busy} error={error} />
        ) : stage === "check" || !result ? (
          <div class="workspace">
            <Editor
              history={history}
              onChange={setHistory}
              issues={issues}
              screenshot={screenshot ? { image: screenshot.image, ...screenshot.geometry } : null}
              uncertain={uncertain}
              onDismissUncertain={() => setUncertainDismissed(true)}
            />
            <SolveCard
              board={board}
              issues={issues}
              uncertainCount={uncertain.length}
              onSolved={(outcome, maxWalls) => {
                setResult({ board, outcome, maxWalls });
                setStage("solved");
              }}
            />
          </div>
        ) : (
          <div class="workspace">
            <Legend onEdit={() => setStage("check")} onNew={startOver} />
            <section class="card board-card">
              <h1 class="title">Your best pasture</h1>
              <p class="muted board-help">
                Place the {countOf(result.outcome.walls.length, "wooden wall")} in the game. The horse can
                graze every wheat tile and nothing else.
              </p>
              <StaticBoard
                board={result.board}
                solution={solution}
                maxCell={52}
                label={`Solved board: ${result.outcome.walls.length} walls fence the horse into a ${result.outcome.evaluation.breakdown.tiles}-tile pasture`}
              />
            </section>
            <ResultCard outcome={result.outcome} maxWalls={result.maxWalls} />
          </div>
        )}
      </main>

      <footer class="footer">
        Based on <a href="https://github.com/dyigitpolat/enclose-horse-solver">enclose-horse-solver</a> by
        Yigit Polat (MIT). An unofficial fan project, not affiliated with enclose.horse.
      </footer>
    </div>
  );
}

/** The three-step progress indicator in the top bar. */
function Stepper({ stage }: { stage: Stage }) {
  const steps: { id: Stage; label: string }[] = [
    { id: "upload", label: "Upload" },
    { id: "check", label: "Check the board" },
    { id: "solved", label: "Solve" },
  ];
  const at = steps.findIndex((s) => s.id === stage);
  return (
    <ol class="stepper" aria-label="Progress">
      {steps.map((s, k) => (
        <li
          key={s.id}
          class={k < at ? "done" : k === at ? "current" : ""}
          aria-current={k === at ? "step" : undefined}
        >
          {k > 0 && <span class="stepper-line" aria-hidden="true" />}
          <span class="stepper-dot">{k < at ? "✓" : k + 1}</span>
          {s.label}
        </li>
      ))}
    </ol>
  );
}
