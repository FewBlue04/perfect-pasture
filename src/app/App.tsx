import { useCallback, useMemo, useState } from "preact/hooks";
import { validateBoard } from "../core/validate";
import { Editor } from "../editor/Editor";
import { blankBoard, startHistory, type History } from "../editor/state";
import { InputPanel } from "./InputPanel";
import { recognizeScreenshot, type Recognized } from "./recognize";
import { SolvePanel, type SolveResult } from "./SolvePanel";

export function App() {
  const [history, setHistory] = useState<History | null>(null);
  const [screenshot, setScreenshot] = useState<Recognized | null>(null);
  const [result, setResult] = useState<SolveResult | null>(null);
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
    } catch (e) {
      setError(e instanceof Error ? e.message : "That screenshot couldn't be read.");
    } finally {
      setBusy(false);
    }
  }, []);

  const onBlank = useCallback((w: number, h: number) => {
    setScreenshot(null);
    setHistory(startHistory(blankBoard(w, h)));
    setResult(null);
    setError(null);
  }, []);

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
  const solution =
    result && board && result.board === board && result.outcome.kind === "solved"
      ? { walls: result.outcome.walls, pen: result.outcome.evaluation.reachable }
      : null;

  return (
    <div class="container">
      <header>
        <h1>
          <span class="icon">🐴</span> Perfect Pasture
        </h1>
        <p class="subtitle">Optimal pens for enclose.horse</p>
      </header>

      {!history || !board ? (
        <div class="panel start-panel">
          <div class="panel-body">
            <InputPanel onImage={onImage} onBlank={onBlank} busy={busy} error={error} />
          </div>
        </div>
      ) : (
        <div class="workspace">
          <div class="panel">
            <div class="panel-header split">
              <h2 class="panel-title">Check the board</h2>
              <button class="link-button" onClick={() => setHistory(null)}>
                ← New board
              </button>
            </div>
            <div class="panel-body">
              <p class="help-text">
                Fix any tile that was read wrong: pick a tool, then click or drag on the board.
              </p>
              <Editor
                history={history}
                onChange={setHistory}
                issues={issues}
                solution={solution}
                screenshot={screenshot ? { image: screenshot.image, ...screenshot.geometry } : null}
                uncertain={uncertain}
                onDismissUncertain={() => setUncertainDismissed(true)}
              />
            </div>
          </div>
          <div class="panel">
            <div class="panel-header">
              <h2 class="panel-title">Solve</h2>
            </div>
            <div class="panel-body">
              <SolvePanel board={board} issues={issues} result={result} onResult={setResult} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
