import { describe, expect, it } from "vitest";
import { boardFromText, boardToText, buildNeighbors, canWall, indexOf } from "../../src/core/board";
import { evaluate, formatBreakdown, wallPlacementErrors } from "../../src/core/evaluate";
import { tileValue } from "../../src/core/scoring";
import { validateBoard } from "../../src/core/validate";

describe("board", () => {
  it("round-trips the text format", () => {
    const rows = ["~~~~~", "~.H.~", "~cAB~", "~p.p~", "~~~~~"];
    expect(boardToText(boardFromText(rows))).toEqual(rows);
  });

  it("links the two portals of a color, and only those", () => {
    const b = boardFromText([".....", ".p.q.", "..H..", ".q.p.", "....."]);
    const n = buildNeighbors(b);
    expect(n[indexOf(b, { x: 1, y: 1 })]).toContain(indexOf(b, { x: 3, y: 3 }));
    expect(n[indexOf(b, { x: 1, y: 1 })]).not.toContain(indexOf(b, { x: 1, y: 3 }));
    expect(n[indexOf(b, { x: 3, y: 1 })]).toContain(indexOf(b, { x: 1, y: 3 }));
  });

  it("allows walls only on empty grass, never under the horse", () => {
    const b = boardFromText(["~.cABp", "H....p"]);
    const wallable = b.tiles.map((_, i) => canWall(b, i));
    expect(wallable).toEqual([false, true, false, false, false, false, false, true, true, true, true, false]);
  });
});

describe("scoring", () => {
  it("scores each tile 1 plus its item bonus", () => {
    expect(tileValue({ kind: "grass" })).toBe(1);
    expect(tileValue({ kind: "portal", portal: "red" })).toBe(1);
    expect(tileValue({ kind: "cherry" })).toBe(4);
    expect(tileValue({ kind: "apple" })).toBe(11);
    expect(tileValue({ kind: "bee" })).toBe(-4);
    expect(tileValue({ kind: "water" })).toBe(0);
  });
});

describe("evaluate", () => {
  // A 3×3 grass room inside a water ring, with a single gap in the ring at (2, 0).
  const room = ["~~.~~", "~cH.~", "~.AB~", "~...~", "~~~~~"];

  it("detects an escape through an unwalled gap", () => {
    expect(evaluate(boardFromText(room), []).escapes).toBe(true);
  });

  it("scores the enclosed region once the gap is walled", () => {
    const e = evaluate(boardFromText(room), [{ x: 2, y: 0 }]);
    expect(e.escapes).toBe(false);
    expect(e.breakdown).toEqual({ tiles: 9, items: { cherry: 1, apple: 1, bee: 1 }, score: 9 + 3 + 10 - 5 });
    expect(formatBreakdown(e.breakdown)).toBe("9 tiles + 1 cherry ×3 + 1 apple ×10 − 1 bee ×5 = 17");
  });

  it("follows portals: a sealed room still leaks if its portal's partner is outside", () => {
    const b = boardFromText(["~~~~~~~", "~.H.~..", "~.p.~p.", "~~~~~..", "......."]);
    expect(evaluate(b, []).escapes).toBe(true);
  });

  it("reports invalid wall placements", () => {
    const b = boardFromText(room);
    expect(
      wallPlacementErrors(
        b,
        [
          { x: 1, y: 1 },
          { x: 2, y: 1 },
          { x: 0, y: 0 },
        ],
        2,
      ),
    ).toEqual([
      "uses 3 walls, limit is 2",
      "wall (1, 1) is not on empty grass",
      "wall (2, 1) is not on empty grass",
      "wall (0, 0) is not on empty grass",
    ]);
  });
});

describe("validateBoard", () => {
  const codes = (rows: string[]) => validateBoard(boardFromText(rows)).map((i) => i.code);

  it("accepts a normal board", () => expect(codes(["~~~", "~H~", "~~~"])).toEqual([]));
  it("needs a horse", () => expect(codes(["...", "...", "..."])).toEqual(["no-horse"]));
  it("rejects a horse on the edge", () => expect(codes(["H..", "...", "..."])).toEqual(["horse-on-edge"]));
  it("rejects a portal without a partner", () =>
    expect(codes(["....", ".Hp.", "....", "...."])).toEqual(["portal-unpaired"]));
  it("rejects three portals of one color", () =>
    expect(codes(["p...", ".Hp.", "....", "...p"])).toEqual(["portal-unpaired"]));
});
