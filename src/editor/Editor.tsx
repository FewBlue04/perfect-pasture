import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { boardToFixture, inBounds, portalGroups, type Point } from "../core/board";
import { PORTAL_COLORS, portalLabel } from "../core/portals";
import type { BoardIssue } from "../core/validate";
import { drawBoard, type ScreenshotOverlay } from "../render/boardCanvas";
import {
  TOOLS,
  applyTool,
  nextPortalColor,
  record,
  redo,
  resizeBoard,
  undo,
  type History,
  type Side,
  type Tool,
} from "./state";

export interface EditorProps {
  history: History;
  onChange: (h: History) => void;
  issues: BoardIssue[];
  /** Solved pen and walls to draw, when the current board has been solved. */
  solution: { walls: Point[]; pen: Set<number> } | null;
  /** Screenshot the board was read from, for the comparison overlay. */
  screenshot: Omit<ScreenshotOverlay, "colOffset" | "rowOffset" | "opacity"> | null;
  /** Tiles the recognizer wasn't sure about and the user hasn't changed yet. */
  uncertain: Point[];
  onDismissUncertain: () => void;
}

const TOOL_ICONS: Record<Tool, string> = {
  grass: "🟩",
  water: "🟦",
  horse: "🐴",
  cherry: "🍒",
  apple: "🍏",
  bee: "🐝",
  portal: "🌀",
};

export function Editor({
  history,
  onChange,
  issues,
  solution,
  screenshot,
  uncertain,
  onDismissUncertain,
}: EditorProps) {
  const board = history.board;
  const [tool, setTool] = useState<Tool>("water");
  const [portalColor, setPortalColor] = useState(PORTAL_COLORS[0].id);
  const [hover, setHover] = useState<Point | null>(null);
  const [overlayOpacity, setOverlayOpacity] = useState(0);
  const [cell, setCell] = useState(32);
  const [copied, setCopied] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  // The board at the start of the current stroke and its latest state (pointer events can outrun renders).
  const stroke = useRef<{ before: typeof board; latest: typeof board; erase: boolean } | null>(null);
  // Latest values for event handlers that outlive a render.
  const live = useRef({ history, tool, portalColor, onChange });
  live.current = { history, tool, portalColor, onChange };

  // Fit the board to the available width (and a sensible height).
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const fit = () => {
      const maxW = wrap.clientWidth;
      // Leave room for the footer controls below the board.
      const top = wrap.getBoundingClientRect().top + window.scrollY;
      const maxH = Math.max(300, window.innerHeight - top - 110);
      const c = Math.floor(Math.min(maxW / board.width, maxH / board.height));
      setCell(Math.max(12, Math.min(48, c)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [board.width, board.height]);

  const highlight = issues.flatMap((i) => i.cells);
  useEffect(() => {
    if (!canvasRef.current) return;
    drawBoard(canvasRef.current, {
      board,
      cell,
      solution,
      highlight,
      uncertain,
      hover,
      overlay:
        screenshot && overlayOpacity > 0
          ? {
              ...screenshot,
              colOffset: -(board.origin?.x ?? 0),
              rowOffset: -(board.origin?.y ?? 0),
              opacity: overlayOpacity,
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
      if (t.tool === "portal" && live.current.tool === "portal") cyclePortalColor();
      else selectTool(t.tool);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function selectTool(t: Tool) {
    setTool(t);
    if (t === "portal") setPortalColor((c) => nextPortalColor(live.current.history.board, c));
  }

  function cyclePortalColor() {
    setPortalColor((c) => {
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
    const { history: h, tool: t, portalColor: color, onChange: change } = live.current;
    const next = applyTool(s.latest, p, erase ? "grass" : t, color);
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
    const { history: h, onChange: change, tool: t, portalColor: color } = live.current;
    change(record(h, s.before, s.latest));
    if (t === "portal" && !s.erase) setPortalColor(nextPortalColor(s.latest, color));
  }

  function resize(side: Side, delta: 1 | -1) {
    const next = resizeBoard(board, side, delta);
    onChange(record(history, board, next));
  }

  async function copyFixture() {
    await navigator.clipboard.writeText(JSON.stringify(boardToFixture(board), null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const counts = new Map([...portalGroups(board)].map(([id, tiles]) => [id, tiles.length]));
  const hoverTile = hover ? board.tiles[hover.y * board.width + hover.x] : null;

  return (
    <div class="editor">
      <div class="toolbar" role="toolbar" aria-label="Tile tools">
        {TOOLS.map((t) => (
          <button
            key={t.tool}
            class={`tool ${tool === t.tool ? "active" : ""}`}
            onClick={() => selectTool(t.tool)}
            title={`${t.label} (${t.key.toUpperCase()})`}
            aria-pressed={tool === t.tool}
          >
            <span class="tool-icon">{TOOL_ICONS[t.tool]}</span>
            <span class="tool-label">{t.label}</span>
            <kbd>{t.key.toUpperCase()}</kbd>
          </button>
        ))}
        <span class="toolbar-spacer" />
        <button
          class="tool"
          onClick={() => onChange(undo(history))}
          disabled={!history.past.length}
          title="Undo (⌘Z)"
        >
          ↶ Undo
        </button>
        <button
          class="tool"
          onClick={() => onChange(redo(history))}
          disabled={!history.future.length}
          title="Redo (⇧⌘Z)"
        >
          ↷ Redo
        </button>
      </div>

      {tool === "portal" && (
        <div class="swatches" aria-label="Portal color">
          {PORTAL_COLORS.map((c, k) => (
            <button
              key={c.id}
              class={`swatch ${portalColor === c.id ? "active" : ""}`}
              style={{ "--swatch": c.hex }}
              onClick={() => setPortalColor(c.id)}
              title={`${c.label}: ${counts.get(c.id) ?? 0} of 2 placed`}
            >
              <span class="swatch-dot">{k + 1}</span>
              <span class="swatch-label">{c.label}</span>
              <span class="swatch-count">{counts.get(c.id) ?? 0}/2</span>
            </button>
          ))}
          <span class="hint">Press P again to change color.</span>
        </div>
      )}

      {uncertain.length > 0 && (
        <div class="uncertain-note">
          <span>
            {uncertain.length} tile{uncertain.length === 1 ? "" : "s"} outlined in amber may be misread. Check{" "}
            {uncertain.length === 1 ? "it" : "them"} against your screenshot.
          </span>
          <button class="link-button" onClick={onDismissUncertain}>
            Looks right
          </button>
        </div>
      )}

      <div class="board-wrap" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          class="board-canvas"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endStroke}
          onPointerCancel={endStroke}
          onPointerLeave={() => setHover(null)}
          onContextMenu={(e) => e.preventDefault()}
        />
      </div>

      <div class="editor-footer">
        <span class="hover-info">
          {hover && hoverTile
            ? `(${hover.x}, ${hover.y}) ${hoverTile.kind === "portal" ? `${portalLabel(hoverTile.portal ?? "")} portal` : hoverTile.kind}`
            : "Click or drag to paint · right-click to erase"}
        </span>
        <span class="size-controls">
          <span class="size-label">
            {board.width} × {board.height}
          </span>
          <ResizeButtons label="Top" onAdd={() => resize("top", 1)} onRemove={() => resize("top", -1)} />
          <ResizeButtons
            label="Bottom"
            onAdd={() => resize("bottom", 1)}
            onRemove={() => resize("bottom", -1)}
          />
          <ResizeButtons label="Left" onAdd={() => resize("left", 1)} onRemove={() => resize("left", -1)} />
          <ResizeButtons
            label="Right"
            onAdd={() => resize("right", 1)}
            onRemove={() => resize("right", -1)}
          />
        </span>
      </div>

      <div class="editor-footer">
        {screenshot ? (
          <label class="overlay-control">
            Compare with screenshot
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={overlayOpacity}
              onInput={(e) => setOverlayOpacity(Number((e.target as HTMLInputElement).value))}
            />
          </label>
        ) : (
          <span />
        )}
        <button
          class="link-button"
          onClick={copyFixture}
          title="Copy this board as JSON (rows + portal legend)"
        >
          {copied ? "Copied ✓" : "Copy board as text"}
        </button>
      </div>
    </div>
  );
}

function ResizeButtons({
  label,
  onAdd,
  onRemove,
}: {
  label: string;
  onAdd: () => void;
  onRemove: () => void;
}) {
  return (
    <span class="resize-group">
      {label}
      <button onClick={onAdd} title={`Add a row/column on the ${label.toLowerCase()}`}>
        +
      </button>
      <button onClick={onRemove} title={`Remove the row/column on the ${label.toLowerCase()}`}>
        −
      </button>
    </span>
  );
}
