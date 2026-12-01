// Scoring and the flood-fill evaluation that every solver answer is checked against.
import { describe, expect, it } from "vitest";
import { boardFromText } from "../../src/core/board";
import { evaluate } from "../../src/core/evaluate";
import { tileValue } from "../../src/core/scoring";
import { wallPlacementErrors } from "../helpers/referee";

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
  });

  it("follows portals: a sealed room still leaks if its portal's partner is outside", () => {
    const b = boardFromText(["~~~~~~~", "~.H.~..", "~.p.~p.", "~~~~~..", "......."]);
    expect(evaluate(b, []).escapes).toBe(true);
  });

  it("throws on a board without a horse", () => {
    expect(() => evaluate(boardFromText(["...", "...", "..."]), [])).toThrow("no horse");
  });
});

describe("wall placement referee (tests/helpers/referee.ts)", () => {
  it("reports invalid wall placements", () => {
    const b = boardFromText(["~~.~~", "~cH.~", "~.AB~", "~...~", "~~~~~"]);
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
