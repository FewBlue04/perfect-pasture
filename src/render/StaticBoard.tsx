// A read-only board, used for the landing-page example and the solved result.
import { useEffect, useRef } from "preact/hooks";
import type { Board, Point } from "../core/board";
import { drawBoard } from "./boardCanvas";
import { useFitCell } from "./useFitCell";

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
