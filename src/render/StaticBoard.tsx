import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Board, Point } from "../core/board";
import { drawBoard } from "./boardCanvas";

interface Props {
  board: Board;
  solution?: { walls: Point[]; pen: Set<number> } | null;
  /** Largest tile size in CSS px; the board shrinks to fit its container. */
  maxCell?: number;
  /** Leave this much room below the board when fitting to the window height. */
  reserveBelow?: number;
  label: string;
}

/** A read-only board in its wooden frame. */
export function StaticBoard({ board, solution, maxCell = 48, reserveBelow = 60, label }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const cell = useFitCell(wrapRef, board.width, board.height, maxCell, reserveBelow);

  useEffect(() => {
    if (canvasRef.current) drawBoard(canvasRef.current, { board, cell, solution });
  }, [board, cell, solution]);

  return (
    <div class="board-fit" ref={wrapRef}>
      <div class="board-frame">
        <canvas ref={canvasRef} role="img" aria-label={label} />
      </div>
    </div>
  );
}

/** Tile size that fits the board in its container's width and in the window below the container's top. */
export function useFitCell(
  wrapRef: { current: HTMLElement | null },
  width: number,
  height: number,
  maxCell: number,
  reserveBelow: number,
) {
  const [cell, setCell] = useState(Math.min(maxCell, 32));
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const frame = 16; // board-frame padding, both sides
    const fit = () => {
      const top = wrap.getBoundingClientRect().top + window.scrollY;
      const maxW = wrap.clientWidth - frame;
      const maxH = Math.max(280, window.innerHeight - top - reserveBelow - frame);
      const c = Math.floor(Math.min(maxW / width, maxH / height));
      setCell(Math.max(12, Math.min(maxCell, c)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [width, height, maxCell, reserveBelow]);
  return cell;
}
