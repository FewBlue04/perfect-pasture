// Editor operations: painting, portal colors, resizing, undo/redo, and which flagged tiles stay flagged.
import { describe, expect, it } from "vitest";
import { MAX_BOARD_SIZE, boardFromText, boardToText } from "../../src/core/board";
import { validateBoard } from "../../src/core/validate";
import {
  applyTool,
  blankBoard,
  nextPortalColor,
  portalCounts,
  record,
  redo,
  resizeBoard,
  startHistory,
  stillUncertain,
  undo,
} from "../../src/editor/state";

const text = boardToText;

describe("applyTool", () => {
  const board = boardFromText(["~~~~~", "~...~", "~.H.~", "~...~", "~~~~~"]);

  it("paints terrain and items", () => {
    let b = applyTool(board, { x: 1, y: 1 }, "cherry");
    b = applyTool(b, { x: 2, y: 1 }, "apple");
    b = applyTool(b, { x: 3, y: 1 }, "bee");
    b = applyTool(b, { x: 1, y: 3 }, "water");
    b = applyTool(b, { x: 0, y: 0 }, "grass");
    expect(text(b)).toEqual([".~~~~", "~cAB~", "~.H.~", "~~..~", "~~~~~"]);
  });

  it("returns the same board when nothing changes", () => {
    expect(applyTool(board, { x: 1, y: 1 }, "grass")).toBe(board);
    expect(applyTool(board, { x: 0, y: 0 }, "water")).toBe(board);
  });

  it("protects the horse's tile from every tool but the horse", () => {
    for (const tool of ["grass", "water", "cherry", "apple", "bee", "portal"] as const) {
      expect(applyTool(board, { x: 2, y: 2 }, tool, "red")).toBe(board);
    }
  });

  it("moves the horse, turning its new tile into grass", () => {
    const b = applyTool(board, { x: 0, y: 0 }, "horse");
    expect(b.horse).toEqual({ x: 0, y: 0 });
    expect(text(b)).toEqual(["H~~~~", "~...~", "~...~", "~...~", "~~~~~"]);
  });

  it("places portals of a chosen color", () => {
    let b = applyTool(board, { x: 1, y: 1 }, "portal", "orange");
    b = applyTool(b, { x: 3, y: 3 }, "portal", "orange");
    expect(b.tiles[6]).toEqual({ kind: "portal", portal: "orange" });
    expect(validateBoard(b)).toEqual([]);
  });
});

describe("nextPortalColor", () => {
  it("keeps the current color until it has a pair, then moves to the next free one", () => {
    let b = blankBoard(6, 6);
    expect(nextPortalColor(b, "orange")).toBe("orange");
    b = applyTool(b, { x: 0, y: 0 }, "portal", "orange");
    expect(nextPortalColor(b, "orange")).toBe("orange");
    b = applyTool(b, { x: 1, y: 0 }, "portal", "orange");
    expect(nextPortalColor(b, "orange")).toBe("red"); // first color in the palette with a free slot
    expect(portalCounts(b)).toEqual(new Map([["orange", 2]]));
  });
});

describe("resizeBoard", () => {
  const board = boardFromText(["~~~~", "~.H~", "~~~~"]);

  it("adds a row on top and shifts the horse down", () => {
    const b = resizeBoard(board, "top", 1);
    expect(text(b)).toEqual(["....", "~~~~", "~.H~", "~~~~"]);
    expect(b.horse).toEqual({ x: 2, y: 2 });
  });

  it("adds and removes columns on either side", () => {
    expect(text(resizeBoard(board, "right", 1))).toEqual(["~~~~.", "~.H~.", "~~~~."]);
    expect(text(resizeBoard(board, "left", -1))).toEqual(["~~~", ".H~", "~~~"]);
  });

  it("drops the horse when its row or column is removed", () => {
    const wide = boardFromText(["~~~~~", "~H..~", "~~~~~"]);
    const b = resizeBoard(resizeBoard(wide, "left", -1), "left", -1);
    expect(b.width).toBe(3);
    expect(b.horse).toBeNull();
  });

  it("won't shrink below 3×3", () => {
    expect(resizeBoard(board, "top", -1)).toBe(board);
  });

  it("grows up to the largest board the reader accepts, and no further", () => {
    const widest = blankBoard(MAX_BOARD_SIZE, 5);
    expect(widest.width).toBe(MAX_BOARD_SIZE);
    expect(resizeBoard(widest, "right", 1)).toBe(widest);
    expect(resizeBoard(widest, "right", -1).width).toBe(MAX_BOARD_SIZE - 1);
    expect(resizeBoard(widest, "bottom", 1).height).toBe(6);
  });

  it("can always shrink a board that is over the limit", () => {
    const huge = { ...blankBoard(5, 5), width: MAX_BOARD_SIZE + 2 };
    huge.tiles = Array.from({ length: huge.width * 5 }, () => ({ kind: "grass" as const }));
    expect(resizeBoard(huge, "left", -1).width).toBe(MAX_BOARD_SIZE + 1);
    expect(resizeBoard(huge, "bottom", -1).height).toBe(4);
  });
});

describe("history", () => {
  it("undoes and redoes whole strokes", () => {
    const a = blankBoard(4, 4);
    const b = applyTool(applyTool(a, { x: 0, y: 0 }, "water"), { x: 1, y: 0 }, "water");
    let h = record(startHistory(a), a, b);
    h = undo(h);
    expect(h.board).toBe(a);
    h = redo(h);
    expect(h.board).toBe(b);
    expect(undo(undo(h)).board).toBe(a); // extra undo is a no-op
  });

  it("does not record a stroke that changed nothing", () => {
    const a = blankBoard(4, 4);
    expect(record(startHistory(a), a, a).past).toHaveLength(0);
  });
});

describe("stillUncertain", () => {
  const read = { ...boardFromText(["~~~~", "~.H~", "~..~", "~~~~"]), origin: { x: 0, y: 0 } };
  const flagged = [
    { x: 1, y: 1 },
    { x: 2, y: 2 },
  ];

  it("keeps flags on tiles the user hasn't changed", () => {
    expect(stillUncertain(read, flagged, read)).toEqual(flagged);
  });

  it("drops a flag once its tile is repainted", () => {
    const edited = applyTool(read, { x: 1, y: 1 }, "water");
    expect(stillUncertain(read, flagged, edited)).toEqual([{ x: 2, y: 2 }]);
  });

  it("drops a flag whose row was removed", () => {
    const shrunk = resizeBoard(read, "bottom", -1);
    const dropped = stillUncertain(read, [{ x: 1, y: 3 }], shrunk);
    expect(dropped).toEqual([]);
  });

  it("moves flags with their tiles when a row is added on top or a column removed on the left", () => {
    const grown = resizeBoard(read, "top", 1);
    expect(stillUncertain(read, flagged, grown)).toEqual([
      { x: 1, y: 2 },
      { x: 2, y: 3 },
    ]);
    // Repainting a flagged tile at its new position drops that flag.
    expect(stillUncertain(read, flagged, applyTool(grown, { x: 1, y: 2 }, "water"))).toEqual([
      { x: 2, y: 3 },
    ]);
    const narrowed = resizeBoard(read, "left", -1);
    expect(stillUncertain(read, flagged, narrowed)).toEqual([
      { x: 0, y: 1 },
      { x: 1, y: 2 },
    ]);
  });
});
