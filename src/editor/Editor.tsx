// The board editor: tool palette, the editable board canvas, resize controls and the screenshot overlay.
import { useEffect, useRef, useState } from "preact/hooks";
import { boardToFixture, inBounds, indexOf, type Point } from "../core/board";
import { countOf, itemPoints } from "../core/format";
import { PORTAL_COLORS, portalColor, portalLabel } from "../core/portals";
import { isItem } from "../core/scoring";
import type { BoardIssue } from "../core/validate";
import { drawBoard, type ScreenshotOverlay } from "../render/boardCanvas";
import { SpriteIcon } from "../render/SpriteIcon";
import { BOARD_COLORS } from "../render/sprites";
import { useFitCell } from "../render/useFitCell";
import {
  TOOLS,
  applyTool,
  nextPortalColor,
  portalCounts,
  record,
  redo,
  resizeBoard,
  undo,
  type History,
  type Side,
  type Tool,
} from "./state";

/** Props for `Editor`. The board and its history are owned by the app; the editor reports changes. */
export interface EditorProps {
  history: History;
  onChange: (h: History) => void;
  issues: BoardIssue[];
  /** Screenshot the board was read from, for the comparison overlay. */
  screenshot: Omit<ScreenshotOverlay, "colOffset" | "rowOffset" | "opacity"> | null;
  /** Tiles the recognizer wasn't sure about and the user hasn't changed yet. */
  uncertain: Point[];
  onDismissUncertain: () => void;
}

/** How long "Copied ✓" stays on the copy button. */
const COPIED_FEEDBACK_MS = 1500;

/** The tool palette and the board card. Rendered as two siblings in the workspace grid. */
export function Editor({
  history,
  onChange,
  issues,
  screenshot,
  uncertain,
  onDismissUncertain,
}: EditorProps) {
  const board = history.board;
  const [tool, setTool] = useState<Tool>("water");
  const [color, setColor] = useState(PORTAL_COLORS[0].id);
  const [hover, setHover] = useState<Point | null>(null);
  const [compare, setCompare] = useState(false);
  const [opacity, setOpacity] = useState(0.5);
  const [resizing, setResizing] = useState(false);
  const [copied, setCopied] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const cell = useFitCell(wrapRef, board.width, board.height, 52, resizing || compare ? 150 : 100);
  // The board at the start of the current stroke and its latest state (pointer events can outrun renders).
  const stroke = useRef<{ before: typeof board; latest: typeof board; erase: boolean } | null>(null);
  // Latest values for event handlers that outlive a render.
  const live = useRef({ history, tool, color, onChange });
  live.current = { history, tool, color, onChange };

  const highlight = issues.flatMap((i) => i.cells);
  useEffect(() => {
    if (!canvasRef.current) return;
    drawBoard(canvasRef.current, {
      board,
      cell,
      highlight,
      uncertain,
      hover,
      overlay:
        screenshot && compare
          ? {
              ...screenshot,
              colOffset: -(board.origin?.x ?? 0),
              rowOffset: -(board.origin?.y ?? 0),
              opacity,
            }
          : null,
    });
  });

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable))
        return;
      const { history: h, onChange: change } = live.current;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        change(e.shiftKey ? redo(h) : undo(h));
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        change(redo(h));
        return;
      }
      if (mod || e.altKey) return;
      const t = TOOLS.find((x) => x.key === e.key.toLowerCase());
      if (!t) return;
      if (t.tool === "portal" && live.current.tool === "portal") cycleColor();
      else selectTool(t.tool);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function selectTool(t: Tool) {
    setTool(t);
    if (t === "portal") setColor((c) => nextPortalColor(live.current.history.board, c));
  }

  function pickColor(id: string) {
    setTool("portal");
    setColor(id);
  }

  function cycleColor() {
    setColor((c) => {
      const k = PORTAL_COLORS.findIndex((p) => p.id === c);
      return PORTAL_COLORS[(k + 1) % PORTAL_COLORS.length].id;
    });
  }

  function tileAt(e: PointerEvent): Point | null {
    const rect = canvasRef.current!.getBoundingClientRect();
    const p = { x: Math.floor((e.clientX - rect.left) / cell), y: Math.floor((e.clientY - rect.top) / cell) };
    return inBounds(live.current.history.board, p) ? p : null;
  }

  function paint(p: Point, erase: boolean) {
    const s = stroke.current;
    if (!s) return;
    const { history: h, tool: t, color: c, onChange: change } = live.current;
    const next = applyTool(s.latest, p, erase ? "grass" : t, c);
    if (next === s.latest) return;
    s.latest = next;
    change({ ...h, board: next });
  }

  function onPointerDown(e: PointerEvent) {
    const p = tileAt(e);
    if (!p || (e.button !== 0 && e.button !== 2)) return;
    e.preventDefault();
    const erase = e.button === 2;
    const start = live.current.history.board;
    stroke.current = { before: start, latest: start, erase };
    canvasRef.current!.setPointerCapture(e.pointerId);
    paint(p, erase);
  }

  function onPointerMove(e: PointerEvent) {
    const p = tileAt(e);
    setHover((prev) => (prev?.x === p?.x && prev?.y === p?.y ? prev : p));
    // The horse is placed, not dragged; portals are placed one at a time.
    if (stroke.current && p && tool !== "horse" && tool !== "portal") paint(p, stroke.current.erase);
  }

  function endStroke() {
    const s = stroke.current;
    stroke.current = null;
    if (!s) return;
    const { history: h, onChange: change, tool: t, color: c } = live.current;
    change(record(h, s.before, s.latest));
    if (t === "portal" && !s.erase) setColor(nextPortalColor(s.latest, c));
  }

  function resize(side: Side, delta: 1 | -1) {
    onChange(record(history, board, resizeBoard(board, side, delta)));
  }

  async function copyFixture() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(boardToFixture(board), null, 2));
    } catch {
      return; // Clipboard access denied or unavailable: leave the button as it is.
    }
    setCopied(true);
    setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
  }

  const counts = portalCounts(board);
  const hoverTile = hover ? board.tiles[indexOf(board, hover)] : null;
  const colorEntry = portalColor(color);

  return (
    <>
      <aside class="card toolbox" aria-label="Tile tools">
        <h2 class="card-label">Paint tiles</h2>
        <div class="tool-list" role="group" aria-label="Tools">
          {TOOLS.map(({ tool: t, label, key }) => (
            <button
              key={t}
              class={`tool ${tool === t ? "active" : ""}`}
              aria-pressed={tool === t}
              onClick={() => selectTool(t)}
              title={`${label} (${key.toUpperCase()})`}
            >
              <ToolIcon tool={t} tint={colorEntry?.hex} />
              <span class="tool-name">
                {label} {isItem(t) && <span class="muted">{itemPoints(t)}</span>}
              </span>
              <kbd>{key.toUpperCase()}</kbd>
            </button>
          ))}
        </div>

        <h3 class="subhead">Portal color</h3>
        <div class="swatches" role="group" aria-label="Portal colors">
          {PORTAL_COLORS.map((c, k) => (
            <button
              key={c.id}
              class={`swatch ${tool === "portal" && color === c.id ? "active" : ""}`}
              style={{ background: c.hex }}
              aria-pressed={tool === "portal" && color === c.id}
              title={`${c.label}: ${counts.get(c.id) ?? 0} of 2 placed`}
              aria-label={`${capitalize(c.label)} portal (${k + 1}): ${counts.get(c.id) ?? 0} of 2 placed`}
              onClick={() => pickColor(c.id)}
            >
              {k + 1}
            </button>
          ))}
        </div>
        <p class="hint">
          {tool === "portal" && colorEntry
            ? `${capitalize(colorEntry.label)}: ${counts.get(color) ?? 0} of 2 placed. Press P again for the next color.`
            : "Pick a color to place portals. Each color is one pair."}
        </p>

        <div class="undo-row">
          <button
            class="btn btn-quiet"
            onClick={() => onChange(undo(history))}
            disabled={!history.past.length}
          >
            ↶ Undo
          </button>
          <button
            class="btn btn-quiet"
            onClick={() => onChange(redo(history))}
            disabled={!history.future.length}
          >
            ↷ Redo
          </button>
        </div>
      </aside>

      <section class="card board-card">
        <div class="board-card-head">
          <h1 class="title">
            Check your board{" "}
            <span class="muted size-label">
              {board.width} × {board.height}
            </span>
          </h1>
          <div class="board-card-actions">
            {screenshot && (
              <label class="checkbox">
                <input
                  type="checkbox"
                  checked={compare}
                  onChange={(e) => setCompare((e.target as HTMLInputElement).checked)}
                />
                Compare with screenshot
              </label>
            )}
            <button class="link-button" onClick={() => setResizing((r) => !r)} aria-expanded={resizing}>
              {resizing ? "Done resizing" : "Resize board"}
            </button>
          </div>
        </div>
        <p class="muted board-help">
          {screenshot ? "Read from your screenshot. " : ""}If a tile looks wrong, pick a tool and click it.
          Right-click resets a tile to grass.
        </p>

        {uncertain.length > 0 && (
          <div class="notice warning uncertain-note">
            <span>
              {countOf(uncertain.length, "tile")} outlined in amber may be misread. Check{" "}
              {uncertain.length === 1 ? "it" : "them"} against your screenshot.
            </span>
            <button class="link-button" onClick={onDismissUncertain}>
              Looks right
            </button>
          </div>
        )}

        {resizing && (
          <div class="resize-row" role="group" aria-label="Add or remove rows and columns">
            {(["top", "bottom", "left", "right"] as Side[]).map((side) => (
              <span class="resize-group" key={side}>
                {capitalize(side)}
                <button onClick={() => resize(side, 1)} aria-label={`Add a row or column on the ${side}`}>
                  +
                </button>
                <button
                  onClick={() => resize(side, -1)}
                  aria-label={`Remove the row or column on the ${side}`}
                >
                  −
                </button>
              </span>
            ))}
          </div>
        )}

        <div class="board-fit" ref={wrapRef}>
          <div class="board-frame">
            <canvas
              ref={canvasRef}
              class="board-canvas"
              role="img"
              aria-label="Editable board"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endStroke}
              onPointerCancel={endStroke}
              onPointerLeave={() => setHover(null)}
              onContextMenu={(e) => e.preventDefault()}
            />
          </div>
        </div>

        {compare && (
          <label class="slider">
            Screenshot opacity
            <input
              type="range"
              min="0.1"
              max="1"
              step="0.05"
              value={opacity}
              onInput={(e) => setOpacity(Number((e.target as HTMLInputElement).value))}
            />
          </label>
        )}

        <div class="board-card-foot">
          <span class="muted">
            {hover && hoverTile
              ? `Column ${hover.x}, row ${hover.y}: ${
                  hoverTile.kind === "portal"
                    ? `${portalLabel(hoverTile.portal ?? "")} portal`
                    : board.horse?.x === hover.x && board.horse?.y === hover.y
                      ? "horse"
                      : hoverTile.kind
                }`
              : "Pointing at a portal outlines its partner."}
          </span>
          <button
            class="link-button quiet"
            onClick={copyFixture}
            title="Copy this board as JSON (rows + portal legend)"
          >
            {copied ? "Copied ✓" : "Copy board as text"}
          </button>
        </div>
      </section>
    </>
  );
}

function ToolIcon({ tool, tint }: { tool: Tool; tint?: string }) {
  const grass = BOARD_COLORS.grassLight;
  switch (tool) {
    case "grass":
      return <SpriteIcon name="tuft" background={grass} />;
    case "water":
      return <SpriteIcon name="water" background={BOARD_COLORS.water} />;
    case "portal":
      return <SpriteIcon name="portal" background={grass} tint={tint ?? PORTAL_COLORS[0].hex} />;
    default:
      return <SpriteIcon name={tool} background={grass} />;
  }
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
